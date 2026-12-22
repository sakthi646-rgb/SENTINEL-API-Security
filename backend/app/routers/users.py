from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_client_ip, require_roles
from app.models import AuditLog, RefreshToken, User, UserRole
from app.schemas import AdminUserCreateRequest, AdminUserUpdateRequest, UserResponse
from app.security.password import hash_password, validate_password_strength
from app.services.audit_service import record_audit_log

router = APIRouter(tags=["User Administration"])


@router.get("/users", response_model=list[UserResponse])
def list_users(
    search: Optional[str] = Query(default=None),
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    q = db.query(User)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(or_(User.username.ilike(term), User.email.ilike(term), User.full_name.ilike(term)))
    return q.order_by(User.created_at.desc()).all()


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def admin_create_user(
    request: Request,
    payload: AdminUserCreateRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    ok, err = validate_password_strength(payload.password)
    if not ok:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=err)

    conflict = db.query(User).filter(or_(User.email == payload.email.lower(), User.username == payload.username)).first()
    if conflict:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username or email already exists.")

    new_user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        username=payload.username.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
    )
    db.add(new_user)
    db.flush()
    record_audit_log(
        db,
        user_id=admin_user.id,
        action="ADMIN_USER_CREATED",
        target_type="User",
        target_id=new_user.id,
        ip_address=get_client_ip(request),
        details={"username": new_user.username, "role": new_user.role.value},
    )
    db.commit()
    db.refresh(new_user)
    return new_user


@router.patch("/users/{user_id}", response_model=UserResponse)
def admin_update_user(
    user_id: int,
    request: Request,
    payload: AdminUserUpdateRequest,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if user.id == admin_user.id and payload.is_active is False:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Administrators cannot deactivate their own account.")

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
        if not payload.is_active:
            db.query(RefreshToken).filter(RefreshToken.user_id == user.id).update({"is_revoked": True})
    if payload.unlock_account:
        user.failed_login_attempts = 0
        user.locked_until = None

    record_audit_log(
        db,
        user_id=admin_user.id,
        action="ADMIN_USER_UPDATED",
        target_type="User",
        target_id=user.id,
        ip_address=get_client_ip(request),
        details={"role": user.role.value, "is_active": user.is_active},
    )
    db.commit()
    db.refresh(user)
    return user


@router.delete("/users/{user_id}")
def admin_delete_user(
    user_id: int,
    request: Request,
    admin_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    if user_id == admin_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot delete your own active admin account.")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    uname = user.username
    db.delete(user)
    record_audit_log(
        db,
        user_id=admin_user.id,
        action="ADMIN_USER_DELETED",
        target_type="User",
        target_id=user_id,
        ip_address=get_client_ip(request),
        details={"username": uname},
    )
    db.commit()
    return {"detail": f"User {uname} deleted."}


@router.get("/audit-logs")
def list_audit_logs(
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "action": r.action,
            "target_type": r.target_type,
            "target_id": r.target_id,
            "ip_address": r.ip_address,
            "details": r.details,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
