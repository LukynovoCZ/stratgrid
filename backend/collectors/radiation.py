from datetime import date, datetime, timedelta
import json
import re
from statistics import median

from pydantic import ValidationError

from backend.collectors.http import CollectionError
from backend.validators.models import GammaRate, Model, RadiationStation, Source, Utc

BFS_STATION = "https://odlinfo.bfs.de/ODL/DE/themen/wo-stehen-die-sonden/karte/_documents/Messstelle.html"


class StationHistory(Model):
    latest: RadiationStation
    hourly: dict[Utc, GammaRate] = {}
    daily: dict[date, GammaRate] = {}


def parse_bfs(body: bytes, source: Source, now: datetime) -> list[RadiationStation]:
    data = json.loads(body)
    if not isinstance(data, dict) or data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
        raise CollectionError("Invalid BfS feature collection")
    stations: dict[str, RadiationStation] = {}
    for row in data["features"]:
        try:
            fields = row["properties"]
            code = fields["kenn"]
            if (
                fields.get("site_status") != 1
                or not re.fullmatch(r"[0-9]{9}", code)
                or fields.get("unit") != "µSv/h"
                or fields.get("duration") != "1h"
                or fields.get("nuclide") != "Gamma-ODL-Brutto"
                or fields.get("validated") not in {1, 2}
                or type(fields.get("value")) not in {float, int}
            ):
                continue
            station = RadiationStation(
                id=f"{source.id}:{code}", source_id=source.id, name=fields["name"], country="DE",
                geometry=row["geometry"], measured_at=fields["end_measure"], dose_usv_h=fields["value"],
                validated=fields["validated"] == 1, source_url=f"{BFS_STATION}?id={code}",
            )
        except (KeyError, AttributeError, TypeError, ValidationError):
            continue
        previous = stations.get(station.id)
        if station.measured_at <= now + timedelta(minutes=5) and (
            previous is None or (station.measured_at, station.validated) > (previous.measured_at, previous.validated)
        ):
            stations[station.id] = station
    if not stations:
        raise CollectionError("No valid BfS hourly readings")
    return list(stations.values())


def remember_radiation(histories: dict[str, StationHistory], stations: list[RadiationStation], now: datetime) -> None:
    today = now.date()
    yesterday = today - timedelta(days=1)
    oldest_day = today - timedelta(days=28)
    for station in stations:
        history = histories.get(station.id) or StationHistory(latest=station)
        previous = history.latest
        if (station.measured_at, station.validated) >= (previous.measured_at, previous.validated):
            history.latest = station
        if station.validated and station.measured_at.date() >= yesterday:
            history.hourly[station.measured_at] = station.dose_usv_h

        # Close days before dropping the hourly samples they were computed from.
        completed: dict[date, list[float]] = {}
        for measured_at, value in history.hourly.items():
            if oldest_day <= measured_at.date() < today:
                completed.setdefault(measured_at.date(), []).append(value)
        history.daily.update({day: median(values) for day, values in completed.items() if len(values) >= 12})
        history.daily = {day: value for day, value in history.daily.items() if oldest_day <= day < today}
        history.hourly = {at: value for at, value in history.hourly.items() if at.date() >= yesterday}
        latest = history.latest
        baseline = median(history.daily.values()) if len(history.daily) >= 3 else None
        latest.baseline_usv_h = baseline
        latest.review = False
        if baseline is not None and latest.validated:
            recent = [history.hourly.get(latest.measured_at - timedelta(hours=offset)) for offset in range(3)]
            margin = max(0.03, baseline * 0.50)
            latest.review = all(value is not None and value >= baseline + margin for value in recent)
        histories[station.id] = history
