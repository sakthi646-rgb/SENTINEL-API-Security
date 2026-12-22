from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import Base, SessionLocal, engine
from app.services.seed_service import seed_presentation_demo_data


def main() -> int:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        summary = seed_presentation_demo_data(db)
        print("Optional presentation demo dataset seeded cleanly (kept separate from production records):")
        print(f"  Users created : {summary['users']}")
        print(f"  API keys      : {summary['keys']}")
        print(f"  Sample logs   : {summary['logs']}")
        print(f"  Sample alerts : {summary['alerts']}")
        print("Demo accounts (for local demo mode only): sentinel_admin / elena_dev / marcus_soc")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
