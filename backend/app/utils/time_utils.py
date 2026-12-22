from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def resolve_time_window(
    range_key: str = "24h",
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
) -> tuple[datetime, datetime, str]:
    now = datetime.now(timezone.utc)
    if start_date and end_date:
        s = ensure_utc(start_date) or now - timedelta(hours=24)
        e = ensure_utc(end_date) or now
        return s, e, "custom"

    mapping = {
        "5m": timedelta(minutes=5),
        "1h": timedelta(hours=1),
        "24h": timedelta(hours=24),
        "7d": timedelta(days=7),
        "30d": timedelta(days=30),
    }
    delta = mapping.get(range_key, timedelta(hours=24))
    return now - delta, now, range_key if range_key in mapping else "24h"
