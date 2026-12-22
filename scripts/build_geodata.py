#!/usr/bin/env python3
"""Rebuild the small, attributed STRATGRID map and administrative catalog."""

from argparse import ArgumentParser
import csv
import io
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import urlencode
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
RUIAN = "https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/MapServer"
NATURAL_EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson"
RUIAN_URL = "https://geoportal.cuzk.gov.cz/Default.aspx?mode=TextMeta&metadataID=CZ-00025712-CUZK_SERIES-MD_AU"
NE_URL = "https://www.naturalearthdata.com/about/terms-of-use/"
CISORP_CSV = "https://apl2.czso.cz/iSMS/do_cis_export?cisjaz=203&format=2&kodcis=65&separator=%2C&typdat=0"
MAX_DOWNLOAD_BYTES = 16_000_000
CENTRAL_EUROPE = (7, 45, 23, 54)
CITY_NAMES = {"Pizen": "Plzeň", "Prague": "Praha", "Usti Nad Labem": "Ústí nad Labem"}


def download(url, name, cache, *, max_bytes=MAX_DOWNLOAD_BYTES):
    saved = cache / name if cache else None
    if saved and saved.is_file():
        return saved.read_bytes()
    request = Request(url, headers={"User-Agent": "STRATGRID geodata build/0.1"})
    with urlopen(request, timeout=60) as response:
        payload = response.read(max_bytes + 1)
    if len(payload) > max_bytes:
        raise ValueError(f"Map response exceeds {max_bytes} bytes: {url}")
    if saved:
        saved.write_bytes(payload)
    return payload


def features(payload):
    data = json.loads(payload)
    if data.get("type") != "FeatureCollection":
        raise ValueError(data.get("error", "Expected a GeoJSON FeatureCollection"))
    return data["features"]


def ruian(layer, fields, cache, *, offset=None):
    params = {
        "f": "geojson", "where": "1=1", "outFields": fields,
        "returnGeometry": "true" if offset is not None else "false", "outSR": "4326",
    }
    if offset is not None:
        params.update(maxAllowableOffset=offset, geometryPrecision=4)
    url = f"{RUIAN}/{layer}/query?{urlencode(params)}"
    return features(download(url, f"geo-{layer}.json", cache))


def natural_earth(name, cache, *, max_bytes=MAX_DOWNLOAD_BYTES):
    file = f"{name}.geojson"
    return features(download(f"{NATURAL_EARTH}/{file}", file, cache, max_bytes=max_bytes))


def geographic_feature(geometry, **properties):
    return {"type": "Feature", "properties": properties, "geometry": geometry}


def geometry_points(coordinates):
    if not coordinates:
        return
    if isinstance(coordinates[0], (int, float)):
        yield coordinates
        return
    for part in coordinates:
        yield from geometry_points(part)


def label_point(geometry):
    """Get an interior label point by scanning across the actual polygon rings."""
    coordinates = geometry["coordinates"]
    polygons = [coordinates] if geometry["type"] == "Polygon" else coordinates
    widest = 0
    point = None
    for polygon in polygons:
        latitudes = [point[1] for point in polygon[0]]
        south, north = min(latitudes), max(latitudes)
        for step in range(1, 10):
            latitude = south + (north - south) * step / 10
            intersections = []
            for ring in polygon:
                for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
                    if min(y1, y2) <= latitude < max(y1, y2):
                        intersections.append(x1 + (latitude - y1) * (x2 - x1) / (y2 - y1))
            intersections.sort()
            for left, right in zip(intersections[::2], intersections[1::2]):
                if right - left > widest:
                    widest = right - left
                    point = [round((left + right) / 2, 5), round(latitude, 5)]
    if point is None:
        raise ValueError("Could not place a label within the boundary")
    return point


def compact_coordinates(coordinates, digits):
    if not coordinates:
        return []
    if isinstance(coordinates[0], (int, float)):
        return [round(value, digits) for value in coordinates]
    return [compact_coordinates(part, digits) for part in coordinates]


def country_feature(item):
    properties = item["properties"]
    code, iso3 = properties["ISO_A2"], properties["ISO_A3"]
    if properties["ISO_A2_EH"] in {"FR", "NO", "TW"}:
        code, iso3 = properties["ISO_A2_EH"], properties["ISO_A3_EH"]
    code = code if code.isascii() and code.isalpha() and len(code) == 2 else None
    iso3 = iso3 if iso3.isascii() and iso3.isalpha() and len(iso3) == 3 else None
    geometry = item["geometry"]
    return geographic_feature(
        {"type": geometry["type"], "coordinates": compact_coordinates(geometry["coordinates"], 4)},
        code=code, iso3=iso3, name=properties["NAME"], continent=properties["CONTINENT"],
        label=[round(properties["LABEL_X"], 4), round(properties["LABEL_Y"], 4)],
    )


def place_features(cache):
    for item in natural_earth("ne_10m_populated_places_simple", cache):
        properties = item["properties"]
        longitude, latitude = item["geometry"]["coordinates"]
        west, south, east, north = CENTRAL_EUROPE
        central = west <= longitude <= east and south <= latitude <= north
        if properties["adm0cap"] != 1 and properties["iso_a2"] != "CZ" and not (
            central and properties["scalerank"] <= 5
        ):
            continue
        geometry = {"type": "Point", "coordinates": [round(longitude, 5), round(latitude, 5)]}
        yield geographic_feature(
            geometry, name=CITY_NAMES.get(properties["name"], properties["name"]),
            country=properties["iso_a2"], rank=properties["scalerank"],
            capital=properties["adm0cap"] == 1,
        )


def river_features(cache):
    west, south, east, north = CENTRAL_EUROPE
    for item in natural_earth("ne_10m_rivers_lake_centerlines", cache):
        geometry = item["geometry"]
        if not any(west <= x <= east and south <= y <= north
                   for x, y in geometry_points(geometry["coordinates"])):
            continue
        properties = item["properties"]
        yield geographic_feature(
            {"type": geometry["type"], "coordinates": compact_coordinates(geometry["coordinates"], 4)},
            name=properties["name"], rank=properties["scalerank"],
        )


def administrative_units(cache):
    country = ruian(19, "kod,nazev,nutslau", cache, offset=0.0015)
    if len(country) != 1:
        raise ValueError("Expected a single Czech state record")
    country_feature = geographic_feature(country[0]["geometry"], code="CZ", name=country[0]["properties"]["nazev"])

    region_index = {}
    regions = []
    for item in repair_polygons(ruian(17, "kod,nazev,nutslau", cache, offset=0.0015)):
        properties = item["properties"]
        id_ = properties["nutslau"]
        geometry = item["geometry"]
        regions.append(geographic_feature(geometry, id=id_, name=properties["nazev"], label=label_point(geometry)))
        region_index[properties["kod"]] = {"id": id_, "name": properties["nazev"], "districts": []}

    districts = []
    district_index = {}
    for item in repair_polygons(ruian(15, "kod,nazev,nutslau,vusc", cache, offset=0.002)):
        properties = item["properties"]
        id_ = properties["nutslau"]
        region = region_index[properties["vusc"]]
        geometry = item["geometry"]
        district = {"id": id_, "name": properties["nazev"]}
        districts.append(geographic_feature(geometry, **district, region=region["id"], label=label_point(geometry)))
        region["districts"].append(district)
        district_index[properties["kod"]] = {"id": id_, "region": region["id"]}

    if len(regions) != 14 or len(districts) != 76:
        raise ValueError(f"Unexpected Czech administrative counts: {len(regions)} regions and {len(districts)} districts")
    for region in region_index.values():
        region["districts"].sort(key=lambda unit: unit["id"])
    return country_feature, regions, districts, region_index, district_index


def orp_catalog(cache, region_index, district_index):
    official = ruian(14, "kod,nazev,okres,vusc", cache)
    by_ruian = {item["properties"]["kod"]: item["properties"] for item in official}
    raw = download(CISORP_CSV, "csu-cisorp.csv", cache).decode("utf-8-sig")
    catalog = {}
    for row in csv.DictReader(io.StringIO(raw)):
        code = row["chodnota"]
        unit = by_ruian[int(row["kod_ruian"])]
        district = district_index.get(unit["okres"])
        region = district["region"] if district else region_index[unit["vusc"]]["id"]
        if code in catalog:
            raise ValueError(f"Duplicate CISORP code {code}")
        catalog[code] = {"name": row["text"], "region": region, "district": district["id"] if district else None}
    if len(catalog) != len(by_ruian):
        raise ValueError(f"CISORP/RÚIAN count mismatch: {len(catalog)} codes and {len(by_ruian)} units")
    return dict(sorted(catalog.items()))


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def write_map(directory, name, features, *, source, license):
    write_json(directory / f"{name}.geojson", {
        "type": "FeatureCollection", "features": list(features), "source": source, "license": license,
    })


def repair_polygons(items, *, simplify=None):
    """Remove subpixel self-intersections introduced by server generalization."""
    with TemporaryDirectory(prefix="stratgrid-map-") as directory:
        source = Path(directory) / "source.geojson"
        output = Path(directory) / "valid.geojson"
        write_json(source, {"type": "FeatureCollection", "features": items})
        options = ["-simplify", str(simplify)] if simplify is not None else []
        subprocess.run(["ogr2ogr", "-f", "GeoJSON", "-makevalid", "-lco", "RFC7946=YES",
                        *options, str(output), str(source)], check=True)
        return features(output.read_bytes())


def central_countries(maps):
    """Clip the overview basemap. Keep these bounds aligned with mapData.ts."""
    with TemporaryDirectory(prefix="stratgrid-central-") as directory:
        output = Path(directory) / "central-europe.geojson"
        subprocess.run(["ogr2ogr", "-f", "GeoJSON", "-clipsrc", "-15", "34", "40", "66",
                        "-lco", "COORDINATE_PRECISION=4", "-lco", "RFC7946=YES",
                        str(output), str(maps / "countries.geojson")], check=True)
        return features(output.read_bytes())


def german_regions(cache):
    items = natural_earth("ne_10m_admin_1_states_provinces", cache, max_bytes=48_000_000)
    states = [geographic_feature(item["geometry"], id=item["properties"]["iso_3166_2"],
                                 country="DE", name=item["properties"]["name"])
              for item in items if item["properties"]["adm0_a3"] == "DEU"]
    if len(states) != 16 or len({item["properties"]["id"] for item in states}) != 16:
        raise ValueError("Expected 16 distinct German states")
    for item in sorted(repair_polygons(states, simplify=0.012), key=lambda row: row["properties"]["id"]):
        geometry = item["geometry"]
        geometry["coordinates"] = compact_coordinates(geometry["coordinates"], 4)
        item["properties"]["label"] = label_point(geometry)
        yield item


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--download-cache", type=Path, help="Optional directory for reusing dated upstream inputs")
    cache = parser.parse_args().download_cache
    if cache:
        cache.mkdir(parents=True, exist_ok=True)

    maps = ROOT / "frontend/public/maps"
    data = ROOT / "data/geo"
    country, regions, districts, region_index, district_index = administrative_units(cache)
    ruian_meta = {"source": RUIAN_URL, "license": "CC-BY-4.0"}
    write_map(maps, "czech-country", [country], **ruian_meta)
    write_map(maps, "czech-regions", sorted(regions, key=lambda f: f["properties"]["id"]), **ruian_meta)
    write_map(maps, "czech-districts", sorted(districts, key=lambda f: f["properties"]["id"]), **ruian_meta)
    write_json(data / "regions.json", sorted(region_index.values(), key=lambda unit: unit["id"]))
    write_json(data / "orp.json", orp_catalog(cache, region_index, district_index))

    ne_meta = {"source": NE_URL, "license": "Public domain"}
    countries = list(map(country_feature, natural_earth("ne_50m_admin_0_countries", cache)))
    write_map(maps, "countries", countries, **ne_meta)
    write_map(maps, "central-europe", central_countries(maps), **ne_meta)
    write_map(maps, "german-regions", german_regions(cache), **ne_meta)
    country_catalog = [item["properties"] for item in countries if item["properties"]["code"]]
    write_json(data / "countries.json", sorted(country_catalog, key=lambda item: item["code"]))
    write_map(maps, "places", place_features(cache), **ne_meta)
    write_map(maps, "rivers", river_features(cache), **ne_meta)


if __name__ == "__main__":
    main()
