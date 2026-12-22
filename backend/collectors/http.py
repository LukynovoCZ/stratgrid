from contextlib import ExitStack
from dataclasses import dataclass
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from ipaddress import ip_address
import logging
import os
from threading import Lock
from time import monotonic, sleep
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

import httpx

from backend.configuration import NetworkSettings

LOGGER = logging.getLogger(__name__)
USER_AGENT = os.getenv("STRATGRID_USER_AGENT", "STRATGRID/0.1")
REDIRECTS = {301, 302, 303, 307, 308}


class CollectionError(Exception):
    pass


def allow_url(url: str, hosts: list[str]) -> str:
    try:
        parts = urlsplit(url)
        if parts.scheme != "https" or parts.username or parts.password or parts.port not in (None, 443):
            raise ValueError
        host = parts.hostname
        if not host or host not in hosts or "." not in host or host.endswith((".local", ".internal", ".localhost")):
            raise ValueError
        try:
            ip_address(host)
        except ValueError:
            return urlunsplit(parts._replace(fragment=""))
    except ValueError:
        pass
    raise CollectionError("URL outside the configured HTTPS hosts")


@dataclass(frozen=True)
class Download:
    url: str
    body: bytes | None
    etag: str | None
    modified: str | None


class CollectorClient:
    def __init__(self, settings: NetworkSettings, client: httpx.Client):
        self.settings = settings
        self.client = client
        self.robots: dict[str, RobotFileParser] = {}
        self.last_requested: dict[str, float] = {}
        self.crawl_delay: dict[str, float] = {}
        self._host_locks: dict[str, Lock] = {}
        self._registry_lock = Lock()
        self._retry_at: dict[str, float] = {}

    def _interval(self, host: str) -> None:
        interval = max(self.settings.min_host_interval_seconds, self.crawl_delay.get(host, 0))
        if interval > 60:
            raise CollectionError("Publisher crawl interval exceeds collection budget")
        now = monotonic()
        backoff = self._retry_at.get(host, now) - now
        if backoff > self.settings.max_backoff_seconds:
            raise CollectionError("Server requested longer backoff")
        wait = max(backoff, interval - (now - self.last_requested.get(host, now - interval)))
        if wait > 0:
            sleep(wait)
        self.last_requested[host] = monotonic()

    def _response(self, url: str, headers: dict[str, str]):
        host = urlsplit(url).hostname or ""
        for attempt in range(self.settings.max_attempts):
            self._interval(host)
            retry_after = None
            try:
                with self.client.stream("GET", url, headers=headers, follow_redirects=False) as response:
                    if response.status_code == 429 or response.status_code >= 500:
                        retry_after = response.headers.get("retry-after")
                        reason = f"HTTP {response.status_code}"
                    else:
                        payload = bytearray()
                        if response.status_code == 200:
                            size = response.headers.get("content-length", "")
                            if size.isdigit() and int(size) > self.settings.max_bytes:
                                raise CollectionError("Response exceeds size limit")
                            for chunk in response.iter_bytes(chunk_size=64 * 1024):
                                payload.extend(chunk)
                                if len(payload) > self.settings.max_bytes:
                                    raise CollectionError("Decoded response exceeds size limit")
                        return response.status_code, response.headers, bytes(payload)
            except httpx.HTTPError as error:
                reason = type(error).__name__
            delay = 2 ** attempt
            if retry_after:
                try:
                    requested = int(retry_after)
                except ValueError:
                    try:
                        requested = (parsedate_to_datetime(retry_after) - datetime.now(UTC)).total_seconds()
                    except (ValueError, TypeError, OverflowError):
                        requested = delay
                # Another connector can share the origin, even after this
                # connector has exhausted its retries.
                self._retry_at[host] = monotonic() + min(max(requested, 0), 2**63 - 1)
                if requested > self.settings.max_backoff_seconds:
                    raise CollectionError("Server requested longer backoff")
                delay = max(delay, requested)
            if attempt + 1 == self.settings.max_attempts:
                raise CollectionError(reason)
            LOGGER.debug("Retrying %s after %s", host, reason)
            sleep(min(self.settings.max_backoff_seconds, delay))
        raise AssertionError("max_attempts must be positive")

    def _robots_allowed(self, url: str, hosts: list[str]) -> bool:
        host = urlsplit(url).hostname or ""
        if host not in self.robots:
            robots_url = f"https://{host}/robots.txt"
            for _ in range(4):
                code, headers, payload = self._response(robots_url, {"User-Agent": USER_AGENT})
                if code not in REDIRECTS:
                    break
                robots_url = allow_url(urljoin(robots_url, headers.get("location", "")), hosts)
            robot = RobotFileParser()
            if code == 200:
                robot.parse(payload.decode("utf-8-sig", errors="replace").splitlines())
            elif code == 403 and host == "www.imis.bfs.de" and urlsplit(url).path == "/ogc/opendata/ows":
                # RFC 9309 permits access when robots.txt is unavailable (4xx).
                # Limit this case to the WFS that BfS explicitly documents for automated public use.
                return True
            elif code in {404, 410}:
                robot.allow_all = True
            else:
                raise CollectionError(f"Unable to verify robots.txt (HTTP {code})")
            self.robots[host] = robot
            rate = robot.request_rate(USER_AGENT)
            delay = robot.crawl_delay(USER_AGENT) or 0
            self.crawl_delay[host] = max(delay, rate.seconds / rate.requests if rate and rate.requests else 0)
        return self.robots[host].can_fetch(USER_AGENT, url)

    def fetch(self, url: str, hosts: list[str], *, etag: str | None = None, modified: str | None = None) -> Download:
        # Reserve every possible redirect destination, including robots.txt
        # redirects. A stable lock order prevents deadlocks for overlapping lists.
        with self._registry_lock:
            locks = [self._host_locks.setdefault(host, Lock()) for host in sorted(set(hosts))]
        with ExitStack() as stack:
            for lock in locks:
                stack.enter_context(lock)
            return self._fetch(url, hosts, etag, modified)

    def _fetch(self, url: str, hosts: list[str], etag: str | None, modified: str | None) -> Download:
        headers = {"User-Agent": USER_AGENT, "Accept": "application/xml, application/geo+json, text/html;q=0.8, */*;q=0.5"}
        if etag:
            headers["If-None-Match"] = etag
        if modified:
            headers["If-Modified-Since"] = modified
        for _ in range(5):
            url = allow_url(url, hosts)
            if not self._robots_allowed(url, hosts):
                raise CollectionError("Blocked by publisher robots.txt")
            code, response_headers, body = self._response(url, headers)
            if code in REDIRECTS:
                url = urljoin(url, response_headers.get("location", ""))
                continue
            if code == 304:
                return Download(url, None, etag, modified)
            if code == 200 and body:
                return Download(url, body, response_headers.get("etag"), response_headers.get("last-modified"))
            raise CollectionError(f"HTTP {code} from data endpoint")
        raise CollectionError("Redirect limit exceeded")
