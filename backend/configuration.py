from pathlib import Path
from typing import Literal

import yaml
from pydantic import Field, TypeAdapter

from backend.validators.models import Category, Model, Source

ROOT = Path(__file__).resolve().parents[1]


class NetworkSettings(Model):
    timeout_seconds: float = Field(gt=0, le=60)
    max_attempts: int = Field(ge=1, le=5)
    max_backoff_seconds: float = Field(ge=0, le=300)
    min_host_interval_seconds: float = Field(ge=0, le=60)
    max_bytes: int = Field(ge=4096, le=16_000_000)


class AISettings(Model):
    disabled: bool
    request_limit: int = Field(ge=0)
    input_character_limit: int = Field(ge=0)
    cost_limit_usd: float = Field(ge=0)


class MapSettings(Model):
    default_layer: Literal["vector", "osm"]
    tile_url: str
    tile_attribution: str


class Settings(Model):
    schema_version: Literal["1.0"]
    methodology_version: str = Field(pattern=r"^\d+\.\d+$")
    timezone: Literal["Europe/Prague"]
    default_language: Literal["cs", "en"]
    default_geography: Literal["CZ", "SK", "EU", "WORLD"]
    archive_days: int = Field(ge=30, le=365)
    max_events: int = Field(ge=1, le=15_000)
    max_source_items: int = Field(ge=1, le=500)
    stale_after_minutes: int = Field(ge=30)
    poll_target_minutes: int = Field(ge=15)
    network: NetworkSettings
    ai: AISettings
    map: MapSettings


def read_yaml(path: Path):
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def load_configuration(root: Path = ROOT):
    settings = Settings.model_validate(read_yaml(root / "config/settings.yaml"))
    categories = TypeAdapter(list[Category]).validate_python(read_yaml(root / "config/categories.yaml")["categories"])
    sources = TypeAdapter(list[Source]).validate_python(read_yaml(root / "config/sources.yaml")["sources"])
    if len({source.id for source in sources}) != len(sources):
        raise ValueError("Duplicate source identifiers")
    if len({category.id for category in categories}) != len(categories):
        raise ValueError("Duplicate category identifiers")
    return settings, categories, sources
