from collections.abc import Iterable
from email.utils import format_datetime
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory
from xml.etree import ElementTree as ET

from pydantic import BaseModel, TypeAdapter

from backend.configuration import Settings
from backend.processors.events import is_active
from backend.validators.models import Alert, Briefing, Category, Event, MediaMention, PublicSource, RadiationArea, RadiationHistory, RadiationStation, Region, Snapshot, SourceArticle, Statistics, Status


def json_bytes(data) -> bytes:
    data = data.model_dump(mode="json") if isinstance(data, BaseModel) else data
    return (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def replace_file(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as handle:
        handle.write(content)
        handle.flush()
        os.fsync(handle.fileno())
        temporary = Path(handle.name)
    try:
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def feeds(snapshot: Snapshot, entries: Iterable[Alert | Event], base_url: str, alerts: bool) -> bytes:
    root = ET.Element("rss", version="2.0")
    channel = ET.SubElement(root, "channel")
    label = "Oficiální výstrahy" if alerts else "Zaznamenané události"
    ET.SubElement(channel, "title").text = f"STRATGRID — {label}"
    ET.SubElement(channel, "link").text = base_url
    ET.SubElement(channel, "description").text = "Nezávislá informační služba. Aktuální stav ověřte u původního zdroje."
    ET.SubElement(channel, "language").text = "cs"
    ET.SubElement(channel, "lastBuildDate").text = format_datetime(snapshot.status.generated_at, usegmt=True)
    for entry in entries:
        item = ET.SubElement(channel, "item")
        ET.SubElement(item, "title").text = entry.title
        article = entry.source if isinstance(entry, Alert) else entry.sources[0]
        ET.SubElement(item, "link").text = str(article.url)
        ET.SubElement(item, "guid", isPermaLink="false").text = f"stratgrid:{entry.event_id}"
        ET.SubElement(item, "description").text = entry.summary
        ET.SubElement(item, "source", url=str(article.url)).text = article.attribution or article.source_id
        if entry.published_at:
            ET.SubElement(item, "pubDate").text = format_datetime(entry.published_at, usegmt=True)
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)


API_SCHEMAS = {
    "events": list[Event], "media": list[MediaMention], "alerts": list[Alert], "sources": list[PublicSource],
    "statistics": Statistics, "briefing": list[Briefing], "regions": list[Region], "status": Status,
    "articles": list[SourceArticle], "categories": list[Category], "radiation": list[RadiationStation], "dashboard": Snapshot,
    "radiation_daily": list[RadiationArea], "radiation_history": RadiationHistory,
}


def export_snapshot(snapshot: Snapshot, settings: Settings, output: Path, base_url: str) -> None:
    target = output / "api/v1"
    data = snapshot.model_dump(mode="json")
    data["articles"] = list({article["article_id"]: article for event in data["events"] for article in event["sources"]}.values())
    config = {
        "default_language": settings.default_language,
        "default_geography": settings.default_geography,
        "archive_days": settings.archive_days,
        "timezone": settings.timezone,
        "map": settings.map.model_dump(mode="json"),
    }
    files = {
        **{f"api/v1/{name}.json": json_bytes(data[name]) for name in API_SCHEMAS if name != "dashboard"},
        "api/v1/dashboard.json": json_bytes(snapshot.model_dump(mode="json", exclude={"radiation", "radiation_daily", "radiation_history"})),
        "api/v1/configuration.json": json_bytes(config),
        "rss.xml": feeds(snapshot, snapshot.events[:50], base_url, False),
        "alerts.xml": feeds(snapshot, (item for item in snapshot.alerts if is_active(item, snapshot.status.generated_at)), base_url, True),
    }
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output, prefix=".staging-") as directory:
        staging = Path(directory)
        for name, content in files.items():
            path = staging / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
        validate_export(staging)
        target.mkdir(parents=True, exist_ok=True)
        for name in files:
            if name != "api/v1/dashboard.json":
                os.replace(staging / name, output / name)
        os.replace(staging / "api/v1/dashboard.json", output / "api/v1/dashboard.json")


def validate_export(output: Path) -> Snapshot:
    api = output / "api/v1"
    parsed = {
        name: TypeAdapter(schema).validate_json((api / f"{name}.json").read_bytes())
        for name, schema in API_SCHEMAS.items()
    }
    snapshot = parsed.pop("dashboard")
    snapshot.radiation = parsed.pop("radiation")
    snapshot.radiation_daily = parsed.pop("radiation_daily")
    snapshot.radiation_history = parsed.pop("radiation_history")
    for name in (set(parsed) - {"articles"}):
        if getattr(snapshot, name) != parsed[name]:
            raise ValueError(f"Inconsistent static export: {name}")
    expected_articles = {article.article_id: article for event in snapshot.events for article in event.sources}
    if {article.article_id: article for article in parsed["articles"]} != expected_articles:
        raise ValueError("Static article index does not match event citations")
    for filename in ("rss.xml", "alerts.xml"):
        root = ET.parse(output / filename).getroot()
        if root.tag != "rss":
            raise ValueError(f"Invalid RSS export: {filename}")
    return snapshot
