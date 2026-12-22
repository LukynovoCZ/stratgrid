from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from itertools import count
from pathlib import Path
from threading import Barrier, Event, local

import httpx
import pytest

from backend.collectors.http import CollectionError, CollectorClient
from backend.configuration import load_configuration
from backend.pipeline import State, produce
from backend.validators.models import SourceState

FIXTURES = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 11, 29, 16, tzinfo=UTC)
SETTINGS, _, SOURCES = load_configuration()


def test_independent_sources_overlap_and_keep_actual_completion_times(monkeypatch):
    monkeypatch.setattr("backend.collectors.http.sleep", lambda _: None)
    enabled = {"nukib", "gdacs", "srti"}
    state = State(sources={source.id: SourceState(last_attempt_at=NOW) for source in SOURCES if source.id not in enabled})
    traffic_received = Event()
    worker = local()
    ticks = count()

    def clock():
        timestamp = NOW + timedelta(seconds=next(ticks))
        if getattr(worker, "traffic", False):
            worker.traffic = False
            traffic_received.set()
        return timestamp

    def reply(request):
        if request.url.path == "/robots.txt":
            return httpx.Response(404)
        if request.url.host == "portal.nukib.gov.cz":
            # A serial collector would never reach the traffic endpoint.
            assert traffic_received.wait(timeout=3)
            return httpx.Response(200, content=(FIXTURES / "rss.xml").read_bytes())
        if request.url.host == "lod.tamtamresearch.com":
            worker.traffic = True
            return httpx.Response(200, content=(FIXTURES / "srti.ttl").read_bytes())
        assert request.url.host == "www.gdacs.org"
        return httpx.Response(400)

    transport = httpx.MockTransport(reply)
    snapshot = produce(state, NOW, clock=clock, transport=transport, check_accreditation=False)
    assert [row.id for row in snapshot.sources] == [source.id for source in SOURCES]
    assert list(state.cache) == ["nukib", "srti"]
    assert snapshot.status.metrics.attempted == 3
    assert snapshot.status.metrics.successful == 2
    assert snapshot.status.metrics.failed == 1
    assert state.sources["gdacs"].availability == "error"
    assert state.last_attempt_at == max(state.sources[key].last_attempt_at for key in enabled)
    assert state.collection_started_at == state.sources["srti"].last_success_at
    assert state.last_success_at == state.sources["nukib"].last_success_at > state.collection_started_at
    second = produce(state, NOW + timedelta(minutes=1), transport=transport, check_accreditation=False)
    assert second.status.metrics.attempted == 0


def test_redirect_targets_share_robots_and_crawl_interval(monkeypatch):
    elapsed = 0.0
    started = Barrier(2, timeout=3)
    requests = []

    def advance(seconds):
        nonlocal elapsed
        elapsed += seconds

    monkeypatch.setattr("backend.collectors.http.sleep", advance)
    monkeypatch.setattr("backend.collectors.http.monotonic", lambda: elapsed)

    def reply(request):
        if request.url.host == "shared.example":
            requests.append((request.url.path, elapsed))
            if request.url.path == "/robots.txt":
                return httpx.Response(200, text="User-agent: *\nCrawl-delay: 5\n")
            return httpx.Response(200, content=b"ok")
        if request.url.path == "/robots.txt":
            return httpx.Response(404)
        return httpx.Response(302, headers={"Location": "https://shared.example/feed"})

    def fetch(host):
        started.wait()
        return client.fetch(f"https://{host}/", [host, "shared.example"]).body

    with httpx.Client(transport=httpx.MockTransport(reply)) as http, ThreadPoolExecutor(max_workers=2) as pool:
        client = CollectorClient(SETTINGS.network, http)
        assert list(pool.map(fetch, ["a.example", "z.example"])) == [b"ok", b"ok"]
    assert [path for path, _ in requests] == ["/robots.txt", "/feed", "/feed"]
    assert all(later - earlier >= 5 for (_, earlier), (_, later) in zip(requests, requests[1:]))


@pytest.mark.parametrize("over_budget", ["robots", "backoff"])
def test_same_host_cannot_bypass_a_publisher_limit(monkeypatch, over_budget):
    monkeypatch.setattr("backend.collectors.http.sleep", lambda _: None)
    requests = []

    def reply(request):
        requests.append(request.url.path)
        if request.url.path == "/robots.txt":
            if over_budget == "robots":
                return httpx.Response(200, text="User-agent: *\nCrawl-delay: 90\n")
            return httpx.Response(404)
        return httpx.Response(429, headers={"Retry-After": "3600"})

    with httpx.Client(transport=httpx.MockTransport(reply)) as http:
        client = CollectorClient(SETTINGS.network, http)
        for path in ["one", "two"]:
            with pytest.raises(CollectionError):
                client.fetch("https://shared.example/" + path, ["shared.example"])
    assert requests == (["/robots.txt"] if over_budget == "robots" else ["/robots.txt", "/one"])


def test_retry_after_applies_to_the_next_connector_and_expires(monkeypatch):
    elapsed = 0.0

    def advance(seconds):
        nonlocal elapsed
        elapsed += seconds

    monkeypatch.setattr("backend.collectors.http.sleep", advance)
    monkeypatch.setattr("backend.collectors.http.monotonic", lambda: elapsed)

    def reply(request):
        if request.url.path == "/robots.txt":
            return httpx.Response(404)
        if request.url.path == "/one":
            return httpx.Response(429, headers={"Retry-After": "9"})
        return httpx.Response(200, content=b"ok")

    settings = SETTINGS.network.model_copy(update={"max_attempts": 1})
    with httpx.Client(transport=httpx.MockTransport(reply)) as http:
        client = CollectorClient(settings, http)
        with pytest.raises(CollectionError, match="429"):
            client.fetch("https://shared.example/one", ["shared.example"])
        blocked_at = elapsed
        advance(2)
        assert client.fetch("https://shared.example/two", ["shared.example"]).body == b"ok"
        assert elapsed == blocked_at + 9
