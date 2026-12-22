from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import and_
from sqlalchemy.orm import Session

from app.models import AlertSeverity, SecurityAlert
from app.monitoring.metrics import SECURITY_ALERTS_TOTAL
from app.utils.time_utils import ensure_utc


def create_security_alert(
    db: Session,
    *,
    alert_type: str,
    severity: AlertSeverity,
    message: str,
    ip_address: Optional[str] = None,
    user_id: Optional[int] = None,
    api_key_id: Optional[int] = None,
    suppress_minutes: int = 5,
) -> Optional[SecurityAlert]:
    """Create a security alert with duplicate-alert suppression for unresolved alerts."""
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=suppress_minutes)
    filters = [
        SecurityAlert.alert_type == alert_type,
        SecurityAlert.is_resolved.is_(False),
        SecurityAlert.created_at >= cutoff,
    ]
    if ip_address is not None:
        filters.append(SecurityAlert.ip_address == ip_address)
    if api_key_id is not None:
        filters.append(SecurityAlert.api_key_id == api_key_id)

    existing = db.query(SecurityAlert).filter(and_(*filters)).first()
    if existing:
        # Escalate severity if the repeated trigger is higher
        rank = {AlertSeverity.LOW: 1, AlertSeverity.MEDIUM: 2, AlertSeverity.HIGH: 3, AlertSeverity.CRITICAL: 4}
        if rank[severity] > rank[existing.severity]:
            existing.severity = severity
            existing.message = message
            db.flush()
        return existing

    alert = SecurityAlert(
        alert_type=alert_type,
        severity=severity,
        message=message,
        ip_address=ip_address,
        user_id=user_id,
        api_key_id=api_key_id,
    )
    db.add(alert)
    db.flush()
    SECURITY_ALERTS_TOTAL.labels(severity=severity.value).inc()
    return alert


def resolve_alert(db: Session, alert: SecurityAlert) -> SecurityAlert:
    alert.is_resolved = True
    alert.resolved_at = datetime.now(timezone.utc)
    db.flush()
    return alert


def reopen_alert(db: Session, alert: SecurityAlert) -> SecurityAlert:
    alert.is_resolved = False
    alert.resolved_at = None
    db.flush()
    return alert
