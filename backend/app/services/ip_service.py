from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.models import IPBlacklist, IPWhitelist
from app.utils.ip_utils import ip_matches_entry
from app.utils.time_utils import ensure_utc


def check_ip_access(db: Session, client_ip: str) -> tuple[bool, Optional[str], bool]:
    """Evaluate IP access using deterministic Deny-Overrides-Allow precedence.

    1. Active, non-expired Blacklist entries block immediately (fails closed).
    2. Active Whitelist entries mark the client as trusted (exempts auto-throttles).
    Returns: (is_allowed, block_reason, is_whitelisted)
    """
    now = datetime.now(timezone.utc)

    blacklist_entries = db.query(IPBlacklist).filter(IPBlacklist.is_active.is_(True)).all()
    for entry in blacklist_entries:
        exp = ensure_utc(entry.expires_at)
        if exp is not None and exp <= now:
            # Automatically deactivate expired temporary blocks
            entry.is_active = False
            db.flush()
            continue
        if ip_matches_entry(client_ip, entry.ip_address):
            return False, entry.reason or "IP address is blacklisted", False

    whitelist_entries = db.query(IPWhitelist).filter(IPWhitelist.is_active.is_(True)).all()
    for entry in whitelist_entries:
        if ip_matches_entry(client_ip, entry.ip_address):
            return True, None, True

    return True, None, False
