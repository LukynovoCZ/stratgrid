"""Publish original topic labels and dated links only. Never fetch linked articles."""

from dataclasses import dataclass
from datetime import datetime
from functools import cache
import re
from urllib.parse import urljoin, urlsplit

import feedparser

from backend.collectors.http import CollectionError
from backend.collectors.parsing import canonical_url, clean_text, date_time, identifier, normalize, safe_feed
from backend.configuration import ROOT, read_yaml
from backend.validators.models import MediaContext, MediaMention, MediaTopic, Source

# Do not convert missing-person appeals, wanted notices and exercises into incident leads.
EXCLUDE = re.compile(r"\b(?:vermisst\w*|zeugenaufruf|zeugen gesucht|fahndung\w*|patrani po|pohresovan\w*|"
                     r"missing person\w*|wanted by|cviceni|exercise|ubung|film(?:s|u)?|videoh\w*)\b")


@cache
def rules(language: str):
    def pattern(value: str):
        return re.compile(r"\b(?:" + value + r")\b")

    config = read_yaml(ROOT / "config/media.yaml")
    extra = config.get("language_specific", {}).get(language, {})
    topics = [(MediaTopic(id=key, category=category, name={"cs": cs, "en": en}), pattern("|".join(filter(None, (regex, extra.get(key))))))
              for key, category, cs, en, regex in config["topics"]]
    countries = [(country, pattern(regex)) for country, regex in config["countries"].items()]
    context = [(MediaContext(cs=cs, en=en), pattern(regex)) for cs, en, regex in config["context"]]
    return topics, countries, context, pattern("|".join(config["ignore_phrases"]))


def context_labels(title: str, vocabulary: list[tuple[MediaContext, re.Pattern[str]]]) -> list[MediaContext]:
    # Only use positions for sorting. Neither matched strings nor snippets reach the index.
    found = [(match.start(), label) for label, regex in vocabulary if (match := regex.search(title))]
    found.sort(key=lambda hit: hit[0])
    return [label for _, label in found[:3]]


@dataclass(frozen=True)
class MediaEdition:
    matches: list[MediaMention]
    newest: datetime
    # In memory only. Revisited links may have been corrected or withdrawn.
    seen: dict[str, datetime]


def parse_media(body: bytes, source: Source, now: datetime) -> MediaEdition:
    safe_feed(body)
    feed = feedparser.parse(body, resolve_relative_uris=False, sanitize_html=True)
    if not feed.version or not feed.entries:
        raise CollectionError("Empty or invalid media feed")
    topics, countries, context, ignore_phrases = rules(source.languages[0])
    selected: dict[str, MediaMention] = {}
    seen: dict[str, datetime] = {}
    for entry in feed.entries[:300]:
        title = normalize(clean_text(entry.get("title"), 360))
        if not title or not entry.get("link"):
            continue
        try:
            raw = urljoin(str(source.endpoint), entry.link)
            parts = urlsplit(raw)
            if (parts.scheme != "https" or parts.port not in {443, None} or "@" in parts.netloc
                    or not parts.path.strip("/") or len(raw) > 1800 or "\\" in raw):
                continue
            url = canonical_url(raw, set(source.allowed_hosts))
            published = date_time(entry.get("published"))
            if not published or published > now:
                continue
        except (ValueError, TypeError, OverflowError, OSError):
            continue
        # The four stations share programme IDs for syndicated stories.
        guid = entry.get("id", "")
        shared = source.origin_group == "sachsen-funkpaket" and re.fullmatch(r"[0-9]{1,16}", guid)
        identity = identifier("sachsen-funkpaket", guid) if shared else identifier(source.id, url)
        if identity in seen and seen[identity] > published:
            continue
        seen[identity] = published
        selected.pop(identity, None)
        if source.id == "ukrainska-pravda" and (
            not parts.path.startswith("/eng/news/") or
            re.search(r"interfax|promoted", str(entry), re.IGNORECASE)
        ):
            continue
        if EXCLUDE.search(title):
            continue
        subject = ignore_phrases.sub(" ", title)
        matches = [topic for topic, regex in topics if regex.search(subject)][:4]
        if not matches:
            continue
        item = MediaMention(
            id=identity, source_id=source.id, url=url, published_at=published, topics=matches,
            countries=[code for code, regex in countries if regex.search(title)][:8],
            context=context_labels(subject, context),
        )
        selected[identity] = item
    if not seen:
        raise CollectionError("No media items passed URL and publication date checks")
    matches = sorted(selected.values(), key=lambda row: row.published_at, reverse=True)
    return MediaEdition(matches, max(seen.values()), seen)
