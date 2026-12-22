from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_client_ip, get_current_user, require_roles
from app.models import AlertSeverity, SecurityAlert, SecurityRule, User, UserRole
from app.schemas import (
    SecurityAlertResponse,
    SecurityRuleCreate,
    SecurityRuleResponse,
    SecurityRuleUpdate,
)
from app.security.threat_detector import compile_safe_pattern
from app.services.alert_service import reopen_alert, resolve_alert
from app.services.audit_service import record_audit_log
from app.utils.pagination import paginate_result

router = APIRouter(tags=["Security Rules & Alerts"])


# ---------------- Alerts ----------------

@router.get("/alerts")
def list_security_alerts(
    severity: Optional[AlertSeverity] = Query(default=None),
    resolved: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(SecurityAlert)
    if current_user.role == UserRole.DEVELOPER:
        own_key_ids = [k.id for k in current_user.api_keys]
        if own_key_ids:
            query = query.filter((SecurityAlert.user_id == current_user.id) | (SecurityAlert.api_key_id.in_(own_key_ids)))
        else:
            query = query.filter(SecurityAlert.user_id == current_user.id)

    if severity is not None:
        query = query.filter(SecurityAlert.severity == severity)
    if resolved is not None:
        query = query.filter(SecurityAlert.is_resolved.is_(resolved))
    if search:
        term = f"%{search.strip()}%"
        query = query.filter((SecurityAlert.alert_type.ilike(term)) | (SecurityAlert.message.ilike(term)) | (SecurityAlert.ip_address.ilike(term)))

    unresolved_count = db.query(SecurityAlert).filter(SecurityAlert.is_resolved.is_(False)).count()
    total = query.count()
    rows = query.order_by(SecurityAlert.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    res = paginate_result([SecurityAlertResponse.model_validate(r) for r in rows], total, page, page_size)
    res["unresolved_count"] = unresolved_count
    return res


@router.patch("/alerts/{alert_id}/resolve", response_model=SecurityAlertResponse)
def resolve_security_alert(
    alert_id: int,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
):
    alert = db.query(SecurityAlert).filter(SecurityAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    if current_user.role == UserRole.DEVELOPER:
        own_ids = {k.id for k in current_user.api_keys}
        if alert.user_id != current_user.id and alert.api_key_id not in own_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot resolve another user's alert.")
    resolve_alert(db, alert)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="ALERT_RESOLVED",
        target_type="SecurityAlert",
        target_id=alert.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(alert)
    return alert


@router.patch("/alerts/{alert_id}/reopen", response_model=SecurityAlertResponse)
def reopen_security_alert(
    alert_id: int,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
):
    alert = db.query(SecurityAlert).filter(SecurityAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    if current_user.role == UserRole.DEVELOPER:
        own_ids = {k.id for k in current_user.api_keys}
        if alert.user_id != current_user.id and alert.api_key_id not in own_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot reopen another user's alert.")
    reopen_alert(db, alert)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="ALERT_REOPENED",
        target_type="SecurityAlert",
        target_id=alert.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(alert)
    return alert


# ---------------- Security Rules ----------------

@router.get("/security-rules", response_model=list[SecurityRuleResponse])
def list_security_rules(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(SecurityRule).order_by(SecurityRule.created_at.desc()).all()


@router.post("/security-rules", response_model=SecurityRuleResponse, status_code=status.HTTP_201_CREATED)
def create_security_rule(
    request: Request,
    payload: SecurityRuleCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    try:
        compile_safe_pattern(payload.pattern)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    exists = db.query(SecurityRule).filter(SecurityRule.rule_name == payload.rule_name.strip()).first()
    if exists:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Rule name already exists.")

    rule = SecurityRule(
        rule_name=payload.rule_name.strip(),
        rule_type=payload.rule_type,
        pattern=payload.pattern,
        action=payload.action,
        severity=payload.severity,
        is_active=payload.is_active,
    )
    db.add(rule)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="SECURITY_RULE_CREATED",
        target_type="SecurityRule",
        target_id=rule.id,
        ip_address=get_client_ip(request),
        details={"rule_name": rule.rule_name, "action": rule.action.value},
    )
    db.commit()
    db.refresh(rule)
    return rule


@router.patch("/security-rules/{rule_id}", response_model=SecurityRuleResponse)
def update_security_rule(
    rule_id: int,
    request: Request,
    payload: SecurityRuleUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    rule = db.query(SecurityRule).filter(SecurityRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Security rule not found.")

    if payload.pattern is not None:
        try:
            compile_safe_pattern(payload.pattern)
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
        rule.pattern = payload.pattern
    if payload.rule_name is not None:
        rule.rule_name = payload.rule_name.strip()
    if payload.rule_type is not None:
        rule.rule_type = payload.rule_type
    if payload.action is not None:
        rule.action = payload.action
    if payload.severity is not None:
        rule.severity = payload.severity
    if payload.is_active is not None:
        rule.is_active = payload.is_active

    record_audit_log(
        db,
        user_id=current_user.id,
        action="SECURITY_RULE_UPDATED",
        target_type="SecurityRule",
        target_id=rule.id,
        ip_address=get_client_ip(request),
        details={"is_active": rule.is_active, "action": rule.action.value},
    )
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/security-rules/{rule_id}")
def delete_security_rule(
    rule_id: int,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    rule = db.query(SecurityRule).filter(SecurityRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Security rule not found.")
    name = rule.rule_name
    db.delete(rule)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="SECURITY_RULE_DELETED",
        target_type="SecurityRule",
        target_id=rule_id,
        ip_address=get_client_ip(request),
        details={"rule_name": name},
    )
    db.commit()
    return {"detail": "Security rule deleted."}
