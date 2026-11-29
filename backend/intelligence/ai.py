"""Optional, bounded evidence selection interface. The public pipeline does not execute a provider."""

from dataclasses import dataclass
import os
from typing import Literal, Protocol

from pydantic import Field

from backend.configuration import AISettings
from backend.validators.models import Event, Identifier, Model


class EvidenceKey(Model):
    event_id: Identifier
    category: Identifier
    source_article_ids: list[Identifier] = Field(min_length=1, max_length=12)


class AISelection(Model):
    task: Literal["briefing_selection"]
    event_ids: list[Identifier] = Field(max_length=12)
    source_article_ids: list[Identifier] = Field(max_length=72)


class Provider(Protocol):
    def quote(self, input_characters: int) -> float: ...
    def select(self, task: Literal["briefing_selection"], evidence: tuple[EvidenceKey, ...], max_cost: float) -> str: ...


@dataclass
class BoundedAI:
    settings: AISettings
    provider: Provider
    requests: int = 0
    characters: int = 0
    reserved_cost: float = 0

    def select_for_briefing(self, events: list[Event]) -> AISelection | None:
        if self.settings.disabled or os.getenv("AI_DISABLED", "true").lower() != "false":
            return None
        evidence = tuple(EvidenceKey(
            event_id=event.event_id, category=event.category,
            source_article_ids=[source.article_id for source in event.sources],
        ) for event in events[:100])
        size = sum(len(item.model_dump_json()) for item in evidence)
        if self.requests >= self.settings.request_limit or self.characters + size > self.settings.input_character_limit:
            return None
        cost = self.provider.quote(size)
        if not 0 <= cost <= self.settings.cost_limit_usd - self.reserved_cost:
            return None
        self.requests += 1
        self.characters += size
        self.reserved_cost += cost
        payload = self.provider.select("briefing_selection", evidence, max_cost=cost)
        if len(payload) > 18_000:
            raise ValueError("Provider response exceeds the limit")
        selection = AISelection.model_validate_json(payload)
        by_event = {item.event_id: set(item.source_article_ids) for item in evidence}
        if any(event_id not in by_event for event_id in selection.event_ids):
            raise ValueError("Provider referenced an unknown event")
        allowed_articles = set().union(*(by_event[event_id] for event_id in selection.event_ids))
        selected_articles = set(selection.source_article_ids)
        if not selected_articles <= allowed_articles or any(
            not by_event[event_id] & selected_articles for event_id in selection.event_ids
        ):
            raise ValueError("Provider citations must support the selected input events")
        return selection
