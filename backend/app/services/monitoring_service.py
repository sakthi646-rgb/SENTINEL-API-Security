from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import APIUsageStats, RequestLog
from app.security.threat_detector import sanitize_dict


def record_request_and_usage(
    db: Session,
    *,
    api_key_id: Optional[int],
    endpoint: str,
    method: str,
    ip_address: str,
    user_agent: str,
    status_code: int,
    response_time_ms: float,
    request_data: Optional[dict[str, Any]] = None,
    response_data: Optional[dict[str, Any]] = None,
    is_threat: bool = False,
    threat_type: Optional[str] = None,
) -> RequestLog:
    log_entry = RequestLog(
        api_key_id=api_key_id,
        endpoint=endpoint[:255],
        method=method.upper()[:16],
        ip_address=ip_address[:64],
        user_agent=(user_agent or "")[:512],
        status_code=status_code,
        response_time=round(response_time_ms, 3),
        request_data=sanitize_dict(request_data) if request_data else None,
        response_data=sanitize_dict(response_data) if response_data else None,
        is_threat=is_threat,
        threat_type=threat_type,
    )
    db.add(log_entry)

    if api_key_id is not None:
        today = datetime.now(timezone.utc).date()
        stat = (
            db.query(APIUsageStats)
            .filter(APIUsageStats.api_key_id == api_key_id, APIUsageStats.date == today)
            .first()
        )
        is_success = 200 <= status_code < 400
        is_blocked = status_code in (403, 429) or is_threat
        is_failed = status_code >= 400
        if stat is None:
            stat = APIUsageStats(
                api_key_id=api_key_id,
                date=today,
                total_requests=1,
                successful_requests=1 if is_success else 0,
                failed_requests=1 if is_failed else 0,
                blocked_requests=1 if is_blocked else 0,
                average_response_time=round(response_time_ms, 3),
            )
            db.add(stat)
        else:
            prev_total = stat.total_requests
            new_total = prev_total + 1
            stat.average_response_time = round(
                ((stat.average_response_time * prev_total) + response_time_ms) / new_total,
                3,
            )
            stat.total_requests = new_total
            if is_success:
                stat.successful_requests += 1
            if is_failed:
                stat.failed_requests += 1
            if is_blocked:
                stat.blocked_requests += 1

    db.flush()
    return log_entry
