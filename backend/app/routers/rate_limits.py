from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_client_ip, get_current_user, require_roles
from app.models import RateLimitRecord, RateLimitRule, User, UserRole
from app.schemas import RateLimitRuleCreate, RateLimitRuleResponse, RateLimitRuleUpdate
from app.services.audit_service import record_audit_log

router = APIRouter(prefix="/rate-limits", tags=["Rate Limiting"])


@router.get("", response_model=list[RateLimitRuleResponse])
def list_rate_limit_rules(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(RateLimitRule).order_by(RateLimitRule.created_at.desc()).all()


@router.post("", response_model=RateLimitRuleResponse, status_code=status.HTTP_201_CREATED)
def create_rate_limit_rule(
    request: Request,
    payload: RateLimitRuleCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    exists = (
        db.query(RateLimitRule)
        .filter(RateLimitRule.endpoint == payload.endpoint.strip(), RateLimitRule.method == payload.method)
        .first()
    )
    if exists:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A rate limit rule for this endpoint and HTTP method already exists.",
        )

    rule = RateLimitRule(
        endpoint=payload.endpoint.strip(),
        method=payload.method,
        limit=payload.limit,
        time_window=payload.time_window,
        is_active=payload.is_active,
    )
    db.add(rule)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="RATE_LIMIT_RULE_CREATED",
        target_type="RateLimitRule",
        target_id=rule.id,
        ip_address=get_client_ip(request),
        details={"endpoint": rule.endpoint, "method": rule.method, "limit": rule.limit, "window": rule.time_window},
    )
    db.commit()
    db.refresh(rule)
    return rule


@router.patch("/{rule_id}", response_model=RateLimitRuleResponse)
def update_rate_limit_rule(
    rule_id: int,
    request: Request,
    payload: RateLimitRuleUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    rule = db.query(RateLimitRule).filter(RateLimitRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate limit rule not found.")

    if payload.endpoint is not None:
        rule.endpoint = payload.endpoint.strip()
    if payload.method is not None:
        rule.method = payload.method
    if payload.limit is not None:
        rule.limit = payload.limit
    if payload.time_window is not None:
        rule.time_window = payload.time_window
    if payload.is_active is not None:
        rule.is_active = payload.is_active

    record_audit_log(
        db,
        user_id=current_user.id,
        action="RATE_LIMIT_RULE_UPDATED",
        target_type="RateLimitRule",
        target_id=rule.id,
        ip_address=get_client_ip(request),
        details={"limit": rule.limit, "is_active": rule.is_active},
    )
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/{rule_id}")
def delete_rate_limit_rule(
    rule_id: int,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    rule = db.query(RateLimitRule).filter(RateLimitRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate limit rule not found.")
    ep = rule.endpoint
    db.delete(rule)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="RATE_LIMIT_RULE_DELETED",
        target_type="RateLimitRule",
        target_id=rule_id,
        ip_address=get_client_ip(request),
        details={"endpoint": ep},
    )
    db.commit()
    return {"detail": "Rate limit rule deleted."}


@router.get("/usage")
def get_live_rate_limit_buckets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return active window usage records paired with configured rule thresholds for visual progress bars."""
    now = datetime.now(timezone.utc)
    records = (
        db.query(RateLimitRecord)
        .filter(RateLimitRecord.window_end >= now)
        .order_by(RateLimitRecord.request_count.desc())
        .limit(25)
        .all()
    )
    if current_user.role == UserRole.DEVELOPER:
        # Restrict per-key identifiers visible to developer's own keys
        own_ids = {f"key:{k.id}" for k in current_user.api_keys}
        records = [r for r in records if r.identifier in own_ids or not r.identifier.startswith("key:")]

    from app.services.rate_limit_service import resolve_effective_limit

    buckets = []
    for rec in records:
        limit, _ = resolve_effective_limit(db, rec.endpoint, rec.method)
        pct = min(100, round((rec.request_count / max(1, limit)) * 100, 1))
        buckets.append(
            {
                "id": rec.id,
                "identifier": rec.identifier if current_user.role == UserRole.ADMIN else ("trusted-scope" if rec.identifier.startswith("ip:") else rec.identifier),
                "endpoint": rec.endpoint,
                "method": rec.method,
                "request_count": rec.request_count,
                "limit": limit,
                "usage_percent": pct,
                "window_end": rec.window_end.isoformat(),
            }
        )
    return {"buckets": buckets}
