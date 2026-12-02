import argparse
from datetime import UTC, datetime
import fcntl
import logging
import os
from pathlib import Path
from urllib.parse import urlsplit

from backend.configuration import ROOT, load_configuration
from backend.pipeline import produce, read_state
from backend.publish import export_snapshot, json_bytes, replace_file, validate_export


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect, validate and export STRATGRID static data")
    parser.add_argument("command", choices=["collect", "validate"])
    parser.add_argument("--output", type=Path, default=ROOT / "frontend/public")
    parser.add_argument("--state", type=Path, default=ROOT / "data/.work/state.json")
    parser.add_argument("--no-network", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--skip-accreditation", action="store_true", help="Skip the SZS register check in isolated audits")
    parser.add_argument("--base-url", default=os.getenv("STRATGRID_PUBLIC_URL") or "http://localhost:3000/")
    options = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    if options.command == "validate":
        snapshot = validate_export(options.output)
        print(f"Validated {len(snapshot.events)} events and {len(snapshot.alerts)} notices")
        return
    address = urlsplit(options.base_url)
    if address.scheme not in {"http", "https"} or not address.hostname or address.username:
        parser.error("--base-url must be an absolute site URL")
    options.state.parent.mkdir(parents=True, exist_ok=True)
    with options.state.with_suffix(".lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            parser.exit(1, "Another STRATGRID collection is running\n")
        state = read_state(options.state)
        settings, _, _ = load_configuration()
        snapshot = produce(state, datetime.now(UTC), network=not options.no_network, force=options.force,
                           clock=lambda: datetime.now(UTC), check_accreditation=not options.skip_accreditation)
        export_snapshot(snapshot, settings, options.output, options.base_url)
        replace_file(options.state, json_bytes(state))
        print(snapshot.status.metrics.model_dump_json())


if __name__ == "__main__":
    main()
