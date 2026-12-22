from __future__ import annotations

from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import AuditLog
from app.security.threat_detector import sanitize_dict


def record_audit_log(
    db: Session,
    *,
    user_id: Optional[int],
    action: str,
    target_type: str,
    target_id: Optional[str | int] = None,
    ip_address: str = "",
    details: Optional[dict[str, Any]] = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user_id,
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        ip_address=ip_address,
        details=sanitize_dict(details) if details else None,
    )
    db.add(entry)
    db.flush()
    return entry
