from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_client_ip, get_current_user, require_roles
from app.models import RateLimitRule, SystemSetting, User, UserRole
from app.schemas import SystemSettingsUpdate
from app.services.audit_service import record_audit_log
from app.services.seed_service import DEFAULT_SETTINGS

router = APIRouter(prefix="/settings", tags=["System Settings"])


@router.get("")
def get_system_settings(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(SystemSetting).all()
    result = {k: info["value"] for k, info in DEFAULT_SETTINGS.items()}
    descriptions = {k: info["desc"] for k, info in DEFAULT_SETTINGS.items()}
    for row in rows:
        if isinstance(row.value, dict) and "v" in row.value:
            result[row.key] = row.value["v"]
        descriptions[row.key] = row.description
    return {"settings": result, "descriptions": descriptions}


@router.patch("")
def update_system_settings(
    request: Request,
    payload: SystemSettingsUpdate,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    updates = payload.model_dump(exclude_none=True)
    for k, val in updates.items():
        row = db.query(SystemSetting).filter(SystemSetting.key == k).first()
        desc = DEFAULT_SETTINGS.get(k, {}).get("desc", "")
        if row is None:
            db.add(SystemSetting(key=k, value={"v": val}, description=desc))
        else:
            row.value = {"v": val}

    if "login_rate_limit_rpm" in updates:
        login_rule = db.query(RateLimitRule).filter(RateLimitRule.endpoint == "/api/v1/auth/login").first()
        if login_rule:
            login_rule.limit = updates["login_rate_limit_rpm"]

    if "global_rate_limit_rpm" in updates:
        general_rule = db.query(RateLimitRule).filter(RateLimitRule.endpoint == "/api/v1/demo/*").first()
        if general_rule:
            general_rule.limit = updates["global_rate_limit_rpm"]

    record_audit_log(
        db,
        user_id=admin_user.id,
        action="SYSTEM_SETTINGS_UPDATED",
        target_type="SystemSetting",
        target_id="global",
        ip_address=get_client_ip(request),
        details=updates,
    )
    db.commit()
    return get_system_settings(admin_user, db)
