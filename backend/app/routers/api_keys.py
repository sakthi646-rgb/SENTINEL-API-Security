from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_client_ip, get_current_user, require_roles
from app.models import APIKey, APIUsageStats, RequestLog, User, UserRole
from app.schemas import APIKeyCreateRequest, APIKeyCreateResponse, APIKeyResponse, APIKeyUpdateRequest
from app.security.api_key_crypto import generate_api_key, mask_api_key
from app.services.audit_service import record_audit_log
from app.utils.pagination import paginate_result

router = APIRouter(prefix="/keys", tags=["API Keys"])


def _serialize_key(key: APIKey, owner_username: Optional[str] = None) -> APIKeyResponse:
    return APIKeyResponse(
        id=key.id,
        name=key.name,
        key_prefix=key.key_prefix,
        masked_key=mask_api_key(key.key_prefix),
        user_id=key.user_id,
        owner_username=owner_username or (key.user.username if key.user else None),
        permissions=list(key.permissions or []),
        rate_limit=key.rate_limit,
        is_active=key.is_active,
        expires_at=key.expires_at,
        last_used_at=key.last_used_at,
        created_at=key.created_at,
        updated_at=key.updated_at,
    )


def _get_accessible_key(db: Session, key_id: int, current_user: User) -> APIKey:
    key = db.query(APIKey).filter(APIKey.id == key_id).first()
    if not key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API key not found.")
    if current_user.role != UserRole.ADMIN and key.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this API key.")
    return key


@router.get("")
def list_api_keys(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(APIKey)
    if current_user.role == UserRole.DEVELOPER:
        query = query.filter(APIKey.user_id == current_user.id)
    elif current_user.role == UserRole.VIEWER:
        # Viewer gets read-only visibility across keys in masked form
        pass

    if search:
        term = f"%{search.strip()}%"
        query = query.filter((APIKey.name.ilike(term)) | (APIKey.key_prefix.ilike(term)))

    if status_filter == "active":
        query = query.filter(APIKey.is_active.is_(True))
    elif status_filter == "inactive":
        query = query.filter(APIKey.is_active.is_(False))

    total = query.count()
    rows = (
        query.order_by(APIKey.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    items = [_serialize_key(r) for r in rows]
    return paginate_result(items, total, page, page_size)


@router.post("", response_model=APIKeyCreateResponse, status_code=status.HTTP_201_CREATED)
def create_api_key(
    request: Request,
    payload: APIKeyCreateRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
):
    raw_key, key_hash, key_prefix = generate_api_key()
    expires_at = (
        datetime.now(timezone.utc) + timedelta(days=payload.expires_in_days)
        if payload.expires_in_days
        else None
    )
    api_key = APIKey(
        key_hash=key_hash,
        key_prefix=key_prefix,
        name=payload.name.strip(),
        user_id=current_user.id,
        permissions=payload.permissions,
        rate_limit=payload.rate_limit,
        is_active=True,
        expires_at=expires_at,
    )
    db.add(api_key)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="API_KEY_CREATED",
        target_type="APIKey",
        target_id=api_key.id,
        ip_address=get_client_ip(request),
        details={"prefix": key_prefix, "permissions": payload.permissions, "rate_limit": payload.rate_limit},
    )
    db.commit()
    db.refresh(api_key)

    base = _serialize_key(api_key, current_user.username).model_dump()
    return APIKeyCreateResponse(**base, raw_key=raw_key)


@router.get("/{key_id}", response_model=APIKeyResponse)
def get_api_key(
    key_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == UserRole.VIEWER:
        key = db.query(APIKey).filter(APIKey.id == key_id).first()
        if not key:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API key not found.")
        return _serialize_key(key)
    key = _get_accessible_key(db, key_id, current_user)
    return _serialize_key(key)


@router.patch("/{key_id}", response_model=APIKeyResponse)
def update_api_key(
    key_id: int,
    request: Request,
    payload: APIKeyUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
):
    key = _get_accessible_key(db, key_id, current_user)
    if payload.name is not None:
        key.name = payload.name.strip()
    if payload.permissions is not None:
        key.permissions = payload.permissions
    if payload.rate_limit is not None:
        key.rate_limit = payload.rate_limit
    if payload.is_active is not None:
        key.is_active = payload.is_active
    if payload.expires_in_days is not None:
        key.expires_at = datetime.now(timezone.utc) + timedelta(days=payload.expires_in_days)

    record_audit_log(
        db,
        user_id=current_user.id,
        action="API_KEY_UPDATED",
        target_type="APIKey",
        target_id=key.id,
        ip_address=get_client_ip(request),
        details={"is_active": key.is_active, "rate_limit": key.rate_limit},
    )
    db.commit()
    db.refresh(key)
    return _serialize_key(key)


@router.delete("/{key_id}")
def revoke_and_delete_api_key(
    key_id: int,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
):
    key = _get_accessible_key(db, key_id, current_user)
    prefix = key.key_prefix
    db.delete(key)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="API_KEY_REVOKED",
        target_type="APIKey",
        target_id=key_id,
        ip_address=get_client_ip(request),
        details={"prefix": prefix},
    )
    db.commit()
    return {"detail": f"API key {prefix} permanently revoked."}


@router.post("/{key_id}/rotate", response_model=APIKeyCreateResponse)
def rotate_api_key(
    key_id: int,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
):
    key = _get_accessible_key(db, key_id, current_user)
    raw_key, new_hash, new_prefix = generate_api_key()
    old_prefix = key.key_prefix
    key.key_hash = new_hash
    key.key_prefix = new_prefix
    key.is_active = True

    record_audit_log(
        db,
        user_id=current_user.id,
        action="API_KEY_ROTATED",
        target_type="APIKey",
        target_id=key.id,
        ip_address=get_client_ip(request),
        details={"old_prefix": old_prefix, "new_prefix": new_prefix},
    )
    db.commit()
    db.refresh(key)
    base = _serialize_key(key).model_dump()
    return APIKeyCreateResponse(**base, raw_key=raw_key)


@router.get("/{key_id}/usage")
def get_api_key_usage(
    key_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    key = db.query(APIKey).filter(APIKey.id == key_id).first()
    if not key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API key not found.")
    if current_user.role == UserRole.DEVELOPER and key.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    daily = (
        db.query(APIUsageStats)
        .filter(APIUsageStats.api_key_id == key.id)
        .order_by(APIUsageStats.date.desc())
        .limit(14)
        .all()
    )
    total_logs = db.query(func.count(RequestLog.id)).filter(RequestLog.api_key_id == key.id).scalar() or 0
    recent_logs = (
        db.query(RequestLog)
        .filter(RequestLog.api_key_id == key.id)
        .order_by(RequestLog.created_at.desc())
        .limit(10)
        .all()
    )
    return {
        "key": _serialize_key(key),
        "total_logged_requests": total_logs,
        "daily_stats": [
            {
                "date": d.date.isoformat(),
                "total_requests": d.total_requests,
                "successful_requests": d.successful_requests,
                "failed_requests": d.failed_requests,
                "blocked_requests": d.blocked_requests,
                "average_response_time": d.average_response_time,
            }
            for d in reversed(daily)
        ],
        "recent_logs": [
            {
                "id": l.id,
                "method": l.method,
                "endpoint": l.endpoint,
                "status_code": l.status_code,
                "response_time": l.response_time,
                "ip_address": l.ip_address,
                "is_threat": l.is_threat,
                "created_at": l.created_at.isoformat(),
            }
            for l in recent_logs
        ],
    }
