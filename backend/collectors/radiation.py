from collections import defaultdict
import csv
from datetime import date, datetime, timedelta
import json
from math import floor, isfinite
import re
from statistics import median
from urllib.parse import urlencode, urljoin, urlsplit, urlunsplit

from bs4 import BeautifulSoup
from pydantic import ValidationError

from backend.collectors.http import CollectionError
from backend.collectors.parsing import clean_text, date_time, identifier
from backend.validators.models import GammaRate, Model, RadiationArea, RadiationStation, Source, Utc

BFS_STATION = "https://odlinfo.bfs.de/ODL/DE/themen/wo-stehen-die-sonden/karte/_documents/Messstelle.html"
HOURLY_METHODS = {"bfs-wfs", "paa-wfs"}
RUSSIAN_REPORT = re.compile(r"20/gamma_(\d{4}\.\d{2}\.\d{2})\.csv")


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


def paa_window(endpoint: str, now: datetime) -> str:
    parts = urlsplit(endpoint)
    start = (now - timedelta(hours=12)).strftime("%Y-%m-%dT%H:00:00Z")
    query = {
        "service": "WFS", "version": "2.0.0", "request": "GetFeature",
        "typeNames": "paa:kcad_siec_pms_moc_dawki_eksport", "outputFormat": "application/json", "srsName": "CRS:84",
        "CQL_FILTER": f"d_kon_pom >= {start}", "sortBy": "d_kon_pom D", "count": "1000",
    }
    return urlunsplit(parts._replace(query=urlencode(query)))


def parse_paa(body: bytes, source: Source, now: datetime) -> list[RadiationStation]:
    data = json.loads(body)
    if not isinstance(data, dict) or data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
        raise CollectionError("Invalid PAA feature collection")
    readings = []
    for row in data["features"]:
        try:
            fields = row["properties"]
            started_at = date_time(fields["d_pocz_pom"])
            measured_at = date_time(fields["d_kon_pom"])
            dose = fields["moc_dawki"]
            geometry = row["geometry"]
            longitude, latitude = geometry["coordinates"]
            name = clean_text(fields["stacja"])
            if (
                not name or type(dose) not in {float, int} or not started_at or not measured_at
                or measured_at - started_at != timedelta(hours=1)
                or not now - timedelta(hours=14) <= measured_at <= now + timedelta(minutes=5)
                or not (13.5 <= longitude <= 25 and 48.5 <= latitude <= 55.5)
            ):
                continue
            station_id = identifier(source.id, name.casefold(), f"{longitude:.4f}", f"{latitude:.4f}")
            readings.append(RadiationStation(
                id=f"{source.id}:{station_id}", source_id=source.id, name=name, country="PL",
                geometry=geometry, measured_at=measured_at, dose_usv_h=dose,
                validated=None, source_url=source.homepage,
            ))
        except (KeyError, AttributeError, TypeError, ValueError):
            continue
    if not readings:
        raise CollectionError("No valid PAA hourly readings")
    return readings


def latest_russian_report(body: bytes, index_url: str, today: date) -> tuple[date, str]:
    reports = []
    for link in BeautifulSoup(body, "html.parser").select("a[href]"):
        href = link.get("href", "")
        match = RUSSIAN_REPORT.fullmatch(href)
        if not match:
            continue
        try:
            day = date.fromisoformat(match[1].replace(".", "-"))
        except ValueError:
            continue
        if day < today:
            reports.append((day, urljoin(index_url, href)))
    if not reports:
        raise CollectionError("No completed daily gamma file in Roshydromet catalogue")
    return max(reports)


def parse_russian_regions(body: bytes, source: Source, day: date, url: str) -> list[RadiationArea]:
    rows = csv.reader(body.decode("cp1251").splitlines(), delimiter=";")
    header = next(rows, [])
    if len(header) != 6 or "гамма" not in header[5] or "мкЗв/ч" not in header[5]:
        raise CollectionError("Unexpected Roshydromet CSV fields")
    # Keep one published reading per site, then discard source names, IDs and coordinates.
    recent: dict[str, tuple[datetime, tuple[int, int], float]] = {}
    for row in rows:
        if len(row) != 6:
            continue
        _, station, lat, lon, local_time, value = row
        try:
            latitude, longitude, dose = float(lat), float(lon), float(value)
            measured = datetime.strptime(local_time, "%d.%m.%Y %H:%M")
        except ValueError:
            continue
        if not station or measured.date() != day or not (
            41 <= latitude < 80 and 19 <= longitude < 60 and isfinite(dose) and dose >= 0
        ):
            continue
        cell = (floor(longitude / 3) * 3, floor(latitude / 2) * 2)
        if station not in recent or measured > recent[station][0]:
            recent[station] = (measured, cell, dose)
    cells: dict[tuple[int, int], list[float]] = defaultdict(list)
    for _, cell, dose in recent.values():
        cells[cell].append(dose)
    regions = [
        RadiationArea(
            id=f"{source.id}:{west}:{south}", source_id=source.id, country="RU",
            bounds=(west, south, west + 3, south + 2), measured_on=day, station_count=len(values),
            median_usv_h=median(values), min_usv_h=min(values), max_usv_h=max(values), source_url=url,
        )
        for (west, south), values in sorted(cells.items()) if len(values) >= 3
    ]
    if not regions:
        raise CollectionError("No regional Roshydromet measurements")
    return regions


def remember_radiation(histories: dict[str, StationHistory], stations: list[RadiationStation], now: datetime) -> None:
    today = now.date()
    yesterday = today - timedelta(days=1)
    oldest_day = today - timedelta(days=28)
    by_station: dict[str, list[RadiationStation]] = defaultdict(list)
    for station in stations:
        by_station[station.id].append(station)
    for station_id, readings in by_station.items():
        history = histories.get(station_id) or StationHistory(latest=readings[0])
        for station in readings:
            previous = history.latest
            if (station.measured_at, station.validated is True) >= (previous.measured_at, previous.validated is True):
                history.latest = station
            if station.validated is not False and station.measured_at.date() >= yesterday:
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
        histories[station_id] = history
