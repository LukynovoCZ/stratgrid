from calendar import timegm
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
import hashlib
import re
import unicodedata
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from bs4 import BeautifulSoup
from defusedxml.ElementTree import fromstring

from backend.collectors.http import CollectionError
from backend.validators.models import Source, SourceArticle


def identifier(*parts: str) -> str:
    digest = hashlib.sha256("\x1f".join(parts).encode("utf-8")).hexdigest()
    return digest[:24]


def clean_text(value: str | None, limit: int = 180) -> str:
    if not value:
        return ""
    if "<" in value:
        html = BeautifulSoup(value, "html.parser")
        for node in html(["script", "style", "iframe", "object"]):
            node.decompose()
        value = html.get_text(" ", strip=True)
    value = "".join(character for character in value if unicodedata.category(character) not in {"Cf", "Cc"} or character.isspace())
    return " ".join(value.split())[:limit].strip()


def normalize(value: str) -> str:
    return "".join(
        character for character in unicodedata.normalize("NFKD", value.casefold())
        if not unicodedata.combining(character)
    )


def date_time(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        value_dt = datetime.fromisoformat(value)
    except ValueError:
        try:
            value_dt = parsedate_to_datetime(value)
        except (TypeError, ValueError, OverflowError):
            return None
    return value_dt.astimezone(UTC) if value_dt.tzinfo else None


def feed_date(value) -> datetime | None:
    return datetime.fromtimestamp(timegm(value), UTC) if value else None


def canonical_url(url: str, hosts: set[str] | None = None) -> str:
    parts = urlsplit(url)
    if parts.scheme not in {"http", "https"} or not parts.hostname or parts.username or parts.password:
        raise ValueError("Invalid source link")
    if hosts is not None and parts.hostname not in hosts:
        raise ValueError("Unexpected source link origin")
    query = urlencode([
        (key, value) for key, value in sorted(parse_qsl(parts.query, keep_blank_values=True))
        if not key.startswith("utm_") and key not in {"fbclid", "gclid"}
    ])
    return urlunsplit(("https", parts.netloc.lower(), parts.path or "/", query, ""))


def article(source: Source, external_id: str, title: str, url: str, published: datetime | None, *, attribution: str | None = None) -> SourceArticle:
    return SourceArticle(
        article_id=identifier(source.id, external_id),
        source_id=source.id, title=title, url=url, published_at=published,
        origin_group=source.origin_group, source_language=source.languages[0], attribution=attribution,
    )


def safe_xml(body: bytes):
    try:
        return fromstring(body, forbid_dtd=True, forbid_entities=True, forbid_external=True)
    except Exception as error:
        raise CollectionError("Invalid XML or prohibited XML declaration") from error


def safe_feed(body: bytes):
    root = safe_xml(body)
    if root.tag.split("}")[-1].lower() not in {"rss", "feed", "rdf"}:
        raise CollectionError("Unexpected feed document")
    return root


def valid_document_name(value: str) -> bool:
    return bool(re.fullmatch(r"alert_cap_[0-9]+_[0-9]+\.xml", value))
