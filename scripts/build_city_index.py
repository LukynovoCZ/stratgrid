"""Build the destination index from the official GeoNames cities5000.zip export."""

import argparse
import io
import json
from pathlib import Path
import zipfile


ROOT = Path(__file__).resolve().parents[1]
EXONYMS = {
    "2761369": ["Vídeň", "Wien"],
    "2867714": ["Mnichov", "München"],
    "2918987": ["Zhořelec"],
    "2935022": ["Drážďany"],
    "3067696": ["Praha"],
    "3081368": ["Vratislav"],
    "3083829": ["Štětín"],
    "3094802": ["Krakov"],
    "756135": ["Varšava", "Warszawa"],
}


def build(archive: Path, output: Path) -> None:
    countries = json.loads((ROOT / "data/geo/countries.json").read_text())
    europe = {country["code"] for country in countries if country["continent"] == "Europe"}
    europe.update({"CY", "TR"})
    cities = []
    with zipfile.ZipFile(archive) as source, source.open("cities5000.txt") as member:
        for line in io.TextIOWrapper(member, encoding="utf-8"):
            identifier, name, ascii_name, alternates, latitude, longitude, _, feature, country, *fields = line.rstrip("\n").split("\t")
            population = int(fields[5])
            if country not in europe and population < 50_000 and feature != "PPLC":
                continue
            available_names = set(alternates.split(","))
            aliases = [alias for alias in EXONYMS.get(identifier, []) if alias in available_names]
            if ascii_name != name and ascii_name not in aliases:
                aliases.append(ascii_name)
            cities.append([name, country, round(float(latitude), 5), round(float(longitude), 5), population, aliases])
    cities.sort(key=lambda city: (-city[4], city[0], city[1], city[2], city[3]))
    output.write_text("[\n" + ",\n".join(json.dumps(city, ensure_ascii=False, separators=(",", ":")) for city in cities) + "\n]\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / "frontend/public/maps/destinations.json")
    args = parser.parse_args()
    build(args.archive, args.output)
