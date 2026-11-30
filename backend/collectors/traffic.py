from datetime import UTC, datetime
import json
from pathlib import Path
import re

from rdflib import DCTERMS, RDF, Graph, Literal, Namespace, URIRef
from rdflib.exceptions import ParserError
from shapely import STRtree, from_wkt
from shapely.geometry import shape

from backend.collectors.http import CollectionError
from backend.collectors.parsing import article, date_time, identifier
from backend.validators.models import Observation, Source

DATEX = Namespace("http://cef.uv.es/lodroadtran18/def/transporte/dtx_srti#")
GEO = Namespace("http://www.opengis.net/ont/geosparql#")
TIME = Namespace("http://www.w3.org/2006/time#")
RESOURCE = re.compile(
    r"https://lod\.tamtamresearch\.com/resource/dtx_srti/SituationRecord/"
    r"([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}_[A-Za-z]+)/[0-9]+",
)
CRS84 = "<http://www.opengis.net/def/crs/OGC/1.3/CRS84>"
TYPES = {
    "AbnormalTraffic": ("Dopravní komplikace", "traffic-disruption"),
    "Accident": ("Dopravní nehoda", "accident"),
    "ConstructionWorks": ("Stavební práce na silnici", "roadworks"),
    "MaintenanceWorks": ("Údržba silnice", "roadworks"),
    "RoadOrCarriagewayOrLaneManagement": ("Dopravní omezení", "restriction"),
    "EnvironmentalObstruction": ("Překážka na silnici", "obstruction"),
    "GeneralObstruction": ("Překážka na silnici", "obstruction"),
    "VehicleObstruction": ("Překážka na silnici", "obstruction"),
    "AnimalPresenceObstruction": ("Překážka na silnici", "obstruction"),
    "WeatherRelatedRoadConditions": ("Zhoršené podmínky na silnici", "road-conditions"),
    "NonWeatherRelatedRoadConditions": ("Zhoršené podmínky na silnici", "road-conditions"),
}


def boundary_index(path: Path):
    try:
        features = json.loads(path.read_bytes())["features"]
    except (OSError, ValueError, KeyError) as error:
        raise CollectionError("Czech administrative boundaries could not be loaded") from error
    return STRtree([shape(feature["geometry"]) for feature in features]), [feature["properties"] for feature in features]


def administrative_area(graph: Graph, record: URIRef, indexes) -> tuple[str | None, str | None, str | None]:
    for term in graph.objects(record, GEO.hasGeometry / GEO.asWKT):
        if not isinstance(term, Literal) or len(term) > 160:
            continue
        value = str(term).removeprefix(CRS84).strip()
        if not value.upper().startswith("POINT"):
            continue
        point = from_wkt(value, on_invalid="ignore")
        if point is None or point.geom_type != "Point" or point.is_empty or not (
            -180 <= point.x <= 180 and -90 <= point.y <= 90
        ):
            continue
        for level, (tree, areas) in indexes:
            matches = tree.query(point, predicate="within")
            if len(matches) == 1:
                area = areas[matches[0]]
                if level == "district":
                    return area["region"], area["id"], area["name"]
                return area["id"], None, area["name"]
    return None, None, None


def parse_srti(body: bytes, source: Source, map_dir: Path) -> list[Observation]:
    try:
        graph = Graph().parse(data=body, format="turtle", publicID=str(source.endpoint))
    except (ParserError, SyntaxError, ValueError, IndexError) as error:
        raise CollectionError("Invalid SRTI Turtle snapshot") from error

    indexes = (
        ("district", boundary_index(map_dir / "czech-districts.geojson")),
        ("region", boundary_index(map_dir / "czech-regions.geojson")),
    )
    records = {}
    recognised_ids = 0
    for node, stable in graph.subject_objects(DCTERMS.isVersionOf):
        match = RESOURCE.fullmatch(str(node)) if isinstance(node, URIRef) else None
        if not match or not isinstance(stable, URIRef) or str(stable) != str(node).rsplit("/", 1)[0]:
            continue
        recognised_ids += 1
        stable_id = match[1]
        type_name = stable_id.split("_", 1)[1]
        if type_name not in TYPES or (node, RDF.type, DATEX[type_name]) not in graph:
            continue
        label, subcategory = TYPES[type_name]
        if (node, DATEX.hasRoadOrCarriagewayOrLaneManagementType, DATEX.roadClosed) in graph:
            label, subcategory = "Uzavírka silnice", "closure"
        created = date_time(str(graph.value(node, DATEX.situationRecordCreationTime) or ""))
        updated = date_time(str(graph.value(node, DATEX.situationRecordVersionTime) or ""))
        previous = records.get(stable_id)
        rank = (updated or created or datetime.min.replace(tzinfo=UTC), int(str(node).rsplit("/", 1)[1]))
        if previous is None or rank > previous[0]:
            records[stable_id] = (rank, node, label, subcategory, created, updated)

    if graph and not recognised_ids:
        raise CollectionError("SRTI snapshot contains no recognised situation records")

    result = []
    validity = DATEX.hasValidity / DATEX.validityTimeSpecification
    for stable_id, (_, node, label, subcategory, created, updated) in records.items():
        region, district, area = administrative_area(graph, node, indexes)
        start = date_time(str(graph.value(node, validity / TIME.hasBeginning / TIME.inXSDDateTime) or ""))
        end = date_time(str(graph.value(node, validity / TIME.hasEnd / TIME.inXSDDateTime) or ""))
        if start and end and start >= end:
            start, end = None, None
        title = f"{label} · {area}" if area else label
        result.append(Observation(
            article=article(source, stable_id, title, str(node), created,
                            attribution="ŘSD / NDIC a TamTam Research, CC BY 4.0"),
            event_key=identifier(source.id, stable_id),
            title=title, summary="Záznam o silniční dopravě z otevřených dat ŘSD / NDIC.",
            kind="institutional", category="transport", subcategory=subcategory, country="CZ",
            region=region, district=district,
            geographic_precision="district" if district else "region" if region else "country",
            source_updated_at=updated, valid_from=start, valid_until=end,
            relevance="direct", tags=["srti"],
        ))
    return result
