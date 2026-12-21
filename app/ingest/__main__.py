"""python -m app.ingest <source> --file PATH   (ingests into WATCHTOWER_DATABASE_URL)"""
import argparse
import json

from app.config import get_settings
from app.db import make_engine, make_session_factory
from app.ingest.runner import run_ingest
from app.ingest.sources import REGISTRY


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("source", choices=sorted(REGISTRY))
    ap.add_argument("--file", required=True)
    args = ap.parse_args()
    factory = make_session_factory(make_engine(get_settings().database_url))
    adapter = REGISTRY[args.source](args.file)
    with factory() as s:
        run = run_ingest(s, adapter)
        print(json.dumps({
            "status": run.status, "read": run.n_read, "inserted": run.n_inserted, "duplicate": run.n_duplicate,
            "rejected": run.n_rejected, "linked": run.n_linked, "excluded": run.n_excluded,
            "exclusion_note": run.exclusion_note,
        }, indent=2))


if __name__ == "__main__":
    main()
