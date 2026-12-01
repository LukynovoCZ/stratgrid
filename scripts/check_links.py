"""Audit curated HTTPS links with bounded requests and per-host pacing."""

import argparse
import json
from time import sleep
from urllib.parse import urlsplit

import httpx

from backend.configuration import ROOT, load_configuration

COMMON = [
    "https://e-sbirka.gov.cz/sb/2021/14",
    "https://e-sbirka.gov.cz/sb/2021/255",
    "https://mv.gov.cz/zakon-o-nakladani-se-zbranemi-v-nekt-pripadech-ovlivnujicich-vnitrni-poradek-nebo-bezpecnost-cr",
    "https://mv.gov.cz/documents/seznamakreditovanychosobdlezakonac14-2021k27-02-2025?disposition=attachment",
    "https://archiv.mv.gov.cz/soubor/zbrojni-prukaz-po-1-lednu-2026.aspx",
    "https://e-sbirka.gov.cz/sb/2024/90",
    "https://gunlex.cz/o-lex/kdo-jsme",
    "https://ligalibe.cz/o-nas/o-organizaci/",
    "https://policie.gov.cz/dopravni-informace/",
    "https://www.72h.gov.cz/",
    "https://www.72h.gov.cz/cs/nouzove-zasoby",
    "https://www.72h.gov.cz/cs/bez-elektriny",
    "https://www.72h.gov.cz/cs/evakuace",
    "https://www.72h.gov.cz/cs/prvni-pomoc",
    "https://www.72h.gov.cz/en/emergency-supplies",
    "https://www.72h.gov.cz/en/power-outage",
    "https://www.72h.gov.cz/en/evacuation",
    "https://www.72h.gov.cz/en/first-aid",
]


def check(url: str, client: httpx.Client) -> tuple[str, int | str]:
    if urlsplit(url).scheme != "https" or urlsplit(url).username:
        return "broken", "Expected a public HTTPS URL"
    try:
        response = client.head(url)
        if response.status_code in {400, 403, 405, 501}:
            with client.stream("GET", url, headers={"Range": "bytes=0-512"}) as fallback:
                code = fallback.status_code
        else:
            code = response.status_code
        outcome = "ok" if code < 400 else "broken" if code in {404, 410} else "check"
        return outcome, code
    except httpx.HTTPError as error:
        return "check", type(error).__name__


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--strict", action="store_true", help="exit nonzero for confirmed 404/410 links")
    flags = parser.parse_args()
    _, _, sources = load_configuration()
    links = {*COMMON}
    for source in sources:
        links.add(str(source.homepage))
        if source.endpoint and source.endpoint_checked_at:
            links.add(str(source.endpoint))
        if source.terms_url:
            links.add(str(source.terms_url))
    editorial = ROOT / "config/editorial.json"
    links.update(item["article"]["url"] for item in json.loads(editorial.read_text(encoding="utf-8")))
    errors = []
    last_host = None
    with httpx.Client(timeout=11, follow_redirects=True, max_redirects=4, headers={"User-Agent": "STRATGRID/0.1 link check"}) as client:
        for link in sorted(links, key=lambda item: (urlsplit(item).netloc, item)):
            token = urlsplit(link)
            if token.netloc == last_host:
                sleep(1)
            result, status = check(link, client)
            print(f"{result:<6} {status!s:<14} {token.netloc}{token.path}")
            if result == "broken":
                errors.append(link)
            last_host = token.netloc
    print(f"Checked {len(links)} curated links, {len(errors)} confirmed broken")
    if flags.strict and errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
