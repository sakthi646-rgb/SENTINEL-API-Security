from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
import platform
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, WebSocket, WebSocketDisconnect, status
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.database import SessionLocal, get_db
from app.dependencies import get_current_user
from app.models import APIKey, APIUsageStats, RequestLog, SecurityAlert, SecurityRule, User, UserRole
from app.monitoring.ws_manager import ws_manager
from app.security.jwt_handler import decode_token
from app.services.report_service import analytics_to_csv, analytics_to_pdf, logs_to_csv
from app.utils.pagination import paginate_result
from app.utils.time_utils import ensure_utc, resolve_time_window

router = APIRouter(tags=["Monitoring & Analytics"])
_PROCESS_START = time.monotonic()


def _scoped_logs_query(db: Session, current_user: User):
    q = db.query(RequestLog)
    if current_user.role == UserRole.DEVELOPER:
        own_ids = [k.id for k in current_user.api_keys]
        if own_ids:
            q = q.filter(RequestLog.api_key_id.in_(own_ids))
        else:
            q = q.filter(RequestLog.id == -1)
    return q


def _bucket_label(dt: datetime, range_key: str) -> str:
    u = ensure_utc(dt) or datetime.now(timezone.utc)
    if range_key in ("5m", "1h"):
        return u.strftime("%H:%M")
    if range_key == "24h":
        return u.strftime("%H:00")
    return u.strftime("%m-%d")


@router.get("/dashboard/stats")
def get_dashboard_stats(
    range_key: str = Query(default="24h", alias="range"),
    start_date: Optional[datetime] = Query(default=None),
    end_date: Optional[datetime] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    since, until, effective_range = resolve_time_window(range_key, start_date, end_date)
    logs_q = _scoped_logs_query(db, current_user).filter(
        RequestLog.created_at >= since,
        RequestLog.created_at <= until,
    )
    logs = logs_q.order_by(RequestLog.created_at.asc()).all()

    total_requests = len(logs)
    successful_requests = sum(1 for l in logs if 200 <= l.status_code < 400)
    failed_requests = sum(1 for l in logs if l.status_code >= 400)
    blocked_requests = sum(1 for l in logs if l.status_code in (403, 429) or l.is_threat)
    detected_threats = sum(1 for l in logs if l.is_threat)
    avg_response_time = round(sum(l.response_time for l in logs) / total_requests, 2) if total_requests else 0.0

    keys_q = db.query(APIKey).filter(APIKey.is_active.is_(True))
    if current_user.role == UserRole.DEVELOPER:
        keys_q = keys_q.filter(APIKey.user_id == current_user.id)
    active_api_keys = keys_q.count()
    active_security_rules = db.query(SecurityRule).filter(SecurityRule.is_active.is_(True)).count()

    # Time-series aggregation
    buckets: dict[str, dict] = {}
    rpm_buckets: dict[str, int] = defaultdict(int)
    threat_counts: dict[str, int] = defaultdict(int)
    endpoint_stats: dict[str, dict] = {}
    key_counts: dict[int, int] = defaultdict(int)

    for l in logs:
        lbl = _bucket_label(l.created_at, effective_range)
        b = buckets.setdefault(
            lbl,
            {"label": lbl, "total": 0, "success": 0, "failed": 0, "blocked": 0, "latency_sum": 0.0},
        )
        b["total"] += 1
        b["latency_sum"] += l.response_time
        if 200 <= l.status_code < 400:
            b["success"] += 1
        if l.status_code >= 400:
            b["failed"] += 1
        if l.status_code in (403, 429) or l.is_threat:
            b["blocked"] += 1

        minute_key = (ensure_utc(l.created_at) or datetime.now(timezone.utc)).strftime("%H:%M")
        rpm_buckets[minute_key] += 1

        if l.is_threat:
            tname = l.threat_type or "Suspicious"
            threat_counts[tname] += 1

        ep = endpoint_stats.setdefault(l.endpoint, {"endpoint": l.endpoint, "requests": 0, "blocked": 0, "latency_sum": 0.0})
        ep["requests"] += 1
        ep["latency_sum"] += l.response_time
        if l.status_code in (403, 429) or l.is_threat:
            ep["blocked"] += 1

        if l.api_key_id:
            key_counts[l.api_key_id] += 1

    traffic_series = [
        {
            "label": b["label"],
            "total": b["total"],
            "success": b["success"],
            "failed": b["failed"],
            "blocked": b["blocked"],
            "avg_latency": round(b["latency_sum"] / max(1, b["total"]), 2),
        }
        for b in buckets.values()
    ][-24:]

    rpm_series = [{"minute": k, "rpm": v} for k, v in list(rpm_buckets.items())[-16:]]
    threat_distribution = [{"name": k, "value": v} for k, v in threat_counts.items()]
    top_endpoints = sorted(
        [
            {
                "endpoint": e["endpoint"],
                "requests": e["requests"],
                "blocked": e["blocked"],
                "avg_latency": round(e["latency_sum"] / max(1, e["requests"]), 2),
            }
            for e in endpoint_stats.values()
        ],
        key=lambda x: x["requests"],
        reverse=True,
    )[:6]

    key_map = {k.id: k for k in db.query(APIKey).all()}
    most_active_keys = sorted(
        [
            {
                "id": kid,
                "name": key_map[kid].name if kid in key_map else f"Key #{kid}",
                "prefix": "redacted" if current_user.role == UserRole.VIEWER else (key_map[kid].key_prefix if kid in key_map else "snt_***"),
                "requests": cnt,
                "rate_limit": key_map[kid].rate_limit if kid in key_map else 100,
            }
            for kid, cnt in key_counts.items()
        ],
        key=lambda x: x["requests"],
        reverse=True,
    )[:5]

    alerts_q = db.query(SecurityAlert)
    if current_user.role == UserRole.DEVELOPER:
        own_ids = [k.id for k in current_user.api_keys]
        if own_ids:
            alerts_q = alerts_q.filter((SecurityAlert.user_id == current_user.id) | (SecurityAlert.api_key_id.in_(own_ids)))
        else:
            alerts_q = alerts_q.filter(SecurityAlert.user_id == current_user.id)
    recent_alerts = alerts_q.order_by(SecurityAlert.created_at.desc()).limit(6).all()

    recent_logs = list(reversed(logs[-12:]))

    return {
        "range": effective_range,
        "cards": {
            "total_requests": total_requests,
            "active_api_keys": active_api_keys,
            "successful_requests": successful_requests,
            "failed_requests": failed_requests,
            "blocked_requests": blocked_requests,
            "detected_threats": detected_threats,
            "avg_response_time": avg_response_time,
            "active_security_rules": active_security_rules,
        },
        "traffic_series": traffic_series,
        "rpm_series": rpm_series,
        "threat_distribution": threat_distribution,
        "top_endpoints": top_endpoints,
        "most_active_keys": most_active_keys,
        "recent_alerts": [
            {
                "id": a.id,
                "alert_type": a.alert_type,
                "severity": a.severity.value,
                "message": a.message,
                "ip_address": a.ip_address,
                "is_resolved": a.is_resolved,
                "created_at": a.created_at.isoformat(),
            }
            for a in recent_alerts
        ],
        "recent_logs": [
            {
                "id": l.id,
                "method": l.method,
                "endpoint": l.endpoint,
                "ip_address": l.ip_address,
                "status_code": l.status_code,
                "response_time": l.response_time,
                "api_key_prefix": "redacted" if current_user.role == UserRole.VIEWER else (key_map[l.api_key_id].key_prefix if l.api_key_id in key_map else None),
                "is_threat": l.is_threat,
                "threat_type": l.threat_type,
                "created_at": l.created_at.isoformat(),
            }
            for l in recent_logs
        ],
        "server_health": {
            "api_status": "Operational",
            "database_status": "Connected",
            "uptime_seconds": int(time.monotonic() - _PROCESS_START),
            "python_version": platform.python_version(),
            "unresolved_alerts": db.query(SecurityAlert).filter(SecurityAlert.is_resolved.is_(False)).count(),
        },
    }


@router.get("/logs")
def list_request_logs(
    search: Optional[str] = Query(default=None),
    method: Optional[str] = Query(default=None),
    status_code: Optional[int] = Query(default=None),
    threat_type: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = _scoped_logs_query(db, current_user)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter((RequestLog.endpoint.ilike(term)) | (RequestLog.ip_address.ilike(term)) | (RequestLog.threat_type.ilike(term)))
    if method:
        q = q.filter(RequestLog.method == method.upper())
    if status_code:
        q = q.filter(RequestLog.status_code == status_code)
    if threat_type:
        if threat_type == "__any__":
            q = q.filter(RequestLog.is_threat.is_(True))
        else:
            q = q.filter(RequestLog.threat_type == threat_type)

    total = q.count()
    rows = q.order_by(RequestLog.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    key_map = {k.id: k.key_prefix for k in db.query(APIKey).all()}

    items = []
    for r in rows:
        prefix = key_map.get(r.api_key_id)
        if current_user.role == UserRole.VIEWER and prefix:
            prefix = "redacted"
        items.append(
            {
                "id": r.id,
                "api_key_id": None if current_user.role == UserRole.VIEWER else r.api_key_id,
                "api_key_prefix": prefix,
                "endpoint": r.endpoint,
                "method": r.method,
                "ip_address": r.ip_address,
                "user_agent": r.user_agent,
                "status_code": r.status_code,
                "response_time": r.response_time,
                "request_data": None if current_user.role == UserRole.VIEWER else r.request_data,
                "response_data": None if current_user.role == UserRole.VIEWER else r.response_data,
                "is_threat": r.is_threat,
                "threat_type": r.threat_type,
                "created_at": r.created_at.isoformat(),
            }
        )
    return paginate_result(items, total, page, page_size)


@router.get("/logs/export")
def export_logs_csv(
    method: Optional[str] = Query(default=None),
    status_code: Optional[int] = Query(default=None),
    threat_type: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = _scoped_logs_query(db, current_user)
    if method:
        q = q.filter(RequestLog.method == method.upper())
    if status_code:
        q = q.filter(RequestLog.status_code == status_code)
    if threat_type:
        q = q.filter(RequestLog.threat_type == threat_type)

    rows = q.order_by(RequestLog.created_at.desc()).limit(1000).all()
    key_map = {k.id: k.key_prefix for k in db.query(APIKey).all()}
    serialized = [
        {
            "id": r.id,
            "created_at": r.created_at.isoformat(),
            "method": r.method,
            "endpoint": r.endpoint,
            "ip_address": r.ip_address,
            "status_code": r.status_code,
            "response_time_ms": r.response_time,
            "api_key_prefix": "redacted" if current_user.role == UserRole.VIEWER else (key_map.get(r.api_key_id) or ""),
            "is_threat": r.is_threat,
            "threat_type": r.threat_type or "",
        }
        for r in rows
    ]
    csv_text = logs_to_csv(serialized)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="sentinel_request_logs.csv"'},
    )


def _compute_analytics(
    db: Session,
    current_user: User,
    start_date: Optional[datetime],
    end_date: Optional[datetime],
    period: str,
) -> dict:
    range_default = {"daily": "24h", "weekly": "7d", "monthly": "30d"}.get(period, "30d")
    since, until, _ = resolve_time_window(range_default, start_date, end_date)
    logs = (
        _scoped_logs_query(db, current_user)
        .filter(RequestLog.created_at >= since, RequestLog.created_at <= until)
        .order_by(RequestLog.created_at.asc())
        .all()
    )

    total = len(logs)
    blocked = sum(1 for l in logs if l.status_code in (403, 429) or l.is_threat)
    threats = sum(1 for l in logs if l.is_threat)
    avg_ms = round(sum(l.response_time for l in logs) / max(1, total), 2)

    day_map: dict[str, dict] = {}
    hour_map: dict[str, int] = {f"{h:02d}:00": 0 for h in range(24)}
    status_dist: dict[str, int] = defaultdict(int)
    ep_map: dict[str, dict] = {}
    key_perf: dict[int, dict] = {}

    for l in logs:
        ts = ensure_utc(l.created_at) or datetime.now(timezone.utc)
        dkey = ts.strftime("%Y-%m-%d")
        dm = day_map.setdefault(dkey, {"date": dkey, "total": 0, "blocked": 0, "threats": 0, "success": 0})
        dm["total"] += 1
        if 200 <= l.status_code < 400:
            dm["success"] += 1
        if l.status_code in (403, 429) or l.is_threat:
            dm["blocked"] += 1
        if l.is_threat:
            dm["threats"] += 1

        hour_map[ts.strftime("%H:00")] += 1
        status_dist[str(l.status_code)] += 1

        ep = ep_map.setdefault(l.endpoint, {"endpoint": l.endpoint, "requests": 0, "blocked": 0, "lat_sum": 0.0})
        ep["requests"] += 1
        ep["lat_sum"] += l.response_time
        if l.status_code in (403, 429) or l.is_threat:
            ep["blocked"] += 1

        if l.api_key_id:
            kp = key_perf.setdefault(l.api_key_id, {"requests": 0, "blocked": 0, "lat_sum": 0.0})
            kp["requests"] += 1
            kp["lat_sum"] += l.response_time
            if l.status_code in (403, 429) or l.is_threat:
                kp["blocked"] += 1

    keys = {k.id: k for k in db.query(APIKey).all()}
    return {
        "period": period,
        "summary": {
            "total_requests": total,
            "blocked_requests": blocked,
            "detected_threats": threats,
            "average_response_time_ms": avg_ms,
            "block_rate_percent": round((blocked / max(1, total)) * 100, 2),
        },
        "usage_timeline": list(day_map.values()),
        "peak_hours": [{"hour": k, "requests": v} for k, v in hour_map.items()],
        "status_distribution": [{"status": k, "count": v} for k, v in sorted(status_dist.items())],
        "endpoint_performance": sorted(
            [
                {
                    "endpoint": e["endpoint"],
                    "requests": e["requests"],
                    "blocked": e["blocked"],
                    "avg_response_time": round(e["lat_sum"] / max(1, e["requests"]), 2),
                }
                for e in ep_map.values()
            ],
            key=lambda x: x["requests"],
            reverse=True,
        ),
        "api_key_performance": [
            {
                "api_key_id": kid,
                "name": keys[kid].name if kid in keys else f"Key #{kid}",
                "key_prefix": "redacted" if current_user.role == UserRole.VIEWER else (keys[kid].key_prefix if kid in keys else "snt_***"),
                "requests": v["requests"],
                "blocked": v["blocked"],
                "avg_response_time": round(v["lat_sum"] / max(1, v["requests"]), 2),
            }
            for kid, v in key_perf.items()
        ],
    }


@router.get("/analytics")
def get_analytics(
    period: str = Query(default="monthly", pattern=r"^(daily|weekly|monthly)$"),
    start_date: Optional[datetime] = Query(default=None),
    end_date: Optional[datetime] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _compute_analytics(db, current_user, start_date, end_date, period)


@router.get("/analytics/export/csv")
def export_analytics_csv(
    period: str = Query(default="monthly", pattern=r"^(daily|weekly|monthly)$"),
    start_date: Optional[datetime] = Query(default=None),
    end_date: Optional[datetime] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = _compute_analytics(db, current_user, start_date, end_date, period)
    return Response(
        content=analytics_to_csv(data),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="sentinel_analytics_report.csv"'},
    )


@router.get("/analytics/export/pdf")
def export_analytics_pdf(
    period: str = Query(default="monthly", pattern=r"^(daily|weekly|monthly)$"),
    start_date: Optional[datetime] = Query(default=None),
    end_date: Optional[datetime] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = _compute_analytics(db, current_user, start_date, end_date, period)
    pdf_bytes = analytics_to_pdf(data, current_user.username)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="sentinel_security_report.pdf"'},
    )


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        db_status = "healthy"
    except Exception:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Database connectivity check failed.")
    return {
        "status": "Security System Initialized",
        "service": "SENTINEL",
        "database": db_status,
        "uptime_seconds": int(time.monotonic() - _PROCESS_START),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.websocket("/ws/monitoring")
async def websocket_monitoring(websocket: WebSocket, token: Optional[str] = Query(default=None)):
    raw_token = token
    if not raw_token:
        auth_hdr = websocket.headers.get("authorization", "")
        if auth_hdr.lower().startswith("bearer "):
            raw_token = auth_hdr[7:].strip()

    if not raw_token:
        await websocket.close(code=4401)
        return

    try:
        payload = decode_token(raw_token, expected_type="access")
        user_id = int(payload["sub"])
    except Exception:
        await websocket.close(code=4401)
        return

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
        if not user:
            await websocket.close(code=4403)
            return
        allowed_keys = {k.id for k in user.api_keys}
        role_val = user.role.value
    finally:
        db.close()

    client = await ws_manager.connect(websocket, user_id=user_id, role=role_val, allowed_key_ids=allowed_keys)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "pong", "ts": datetime.now(timezone.utc).isoformat()})
    except WebSocketDisconnect:
        await ws_manager.disconnect(client)
    except Exception:
        await ws_manager.disconnect(client)
