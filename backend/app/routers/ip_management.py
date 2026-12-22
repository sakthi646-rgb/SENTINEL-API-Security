from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_client_ip, get_current_user, require_roles
from app.models import AuditLog, IPBlacklist, IPWhitelist, User, UserRole
from app.schemas import (
    IPBlacklistCreate,
    IPBlacklistResponse,
    IPBlacklistUpdate,
    IPWhitelistCreate,
    IPWhitelistResponse,
    IPWhitelistUpdate,
)
from app.services.audit_service import record_audit_log

router = APIRouter(tags=["IP Access Management"])


# ---------------- Whitelist ----------------

@router.get("/whitelist", response_model=list[IPWhitelistResponse])
def list_whitelist(
    search: Optional[str] = Query(default=None),
    active_only: Optional[bool] = Query(default=None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(IPWhitelist)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter((IPWhitelist.ip_address.ilike(term)) | (IPWhitelist.description.ilike(term)))
    if active_only is not None:
        q = q.filter(IPWhitelist.is_active.is_(active_only))
    return q.order_by(IPWhitelist.created_at.desc()).all()


@router.post("/whitelist", response_model=IPWhitelistResponse, status_code=status.HTTP_201_CREATED)
def add_whitelist_ip(
    request: Request,
    payload: IPWhitelistCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    if db.query(IPWhitelist).filter(IPWhitelist.ip_address == payload.ip_address).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="IP address already whitelisted.")
    entry = IPWhitelist(
        ip_address=payload.ip_address,
        description=payload.description.strip(),
        is_active=payload.is_active,
    )
    db.add(entry)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="IP_WHITELIST_ADDED",
        target_type="IPWhitelist",
        target_id=entry.id,
        ip_address=get_client_ip(request),
        details={"ip": entry.ip_address},
    )
    db.commit()
    db.refresh(entry)
    return entry


@router.patch("/whitelist/{entry_id}", response_model=IPWhitelistResponse)
def update_whitelist_ip(
    entry_id: int,
    request: Request,
    payload: IPWhitelistUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    entry = db.query(IPWhitelist).filter(IPWhitelist.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Whitelist entry not found.")
    if payload.ip_address is not None:
        entry.ip_address = payload.ip_address
    if payload.description is not None:
        entry.description = payload.description.strip()
    if payload.is_active is not None:
        entry.is_active = payload.is_active
    record_audit_log(
        db,
        user_id=current_user.id,
        action="IP_WHITELIST_UPDATED",
        target_type="IPWhitelist",
        target_id=entry.id,
        ip_address=get_client_ip(request),
        details={"ip": entry.ip_address, "is_active": entry.is_active},
    )
    db.commit()
    db.refresh(entry)
    return entry


@router.delete("/whitelist/{entry_id}")
def delete_whitelist_ip(
    entry_id: int,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    entry = db.query(IPWhitelist).filter(IPWhitelist.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Whitelist entry not found.")
    ip = entry.ip_address
    db.delete(entry)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="IP_WHITELIST_REMOVED",
        target_type="IPWhitelist",
        target_id=entry_id,
        ip_address=get_client_ip(request),
        details={"ip": ip},
    )
    db.commit()
    return {"detail": f"Removed {ip} from whitelist."}


# ---------------- Blacklist ----------------

@router.get("/blacklist", response_model=list[IPBlacklistResponse])
def list_blacklist(
    search: Optional[str] = Query(default=None),
    active_only: Optional[bool] = Query(default=None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(IPBlacklist)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter((IPBlacklist.ip_address.ilike(term)) | (IPBlacklist.reason.ilike(term)))
    if active_only is not None:
        q = q.filter(IPBlacklist.is_active.is_(active_only))
    return q.order_by(IPBlacklist.created_at.desc()).all()


@router.post("/blacklist", response_model=IPBlacklistResponse, status_code=status.HTTP_201_CREATED)
def add_blacklist_ip(
    request: Request,
    payload: IPBlacklistCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    if db.query(IPBlacklist).filter(IPBlacklist.ip_address == payload.ip_address).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="IP address already blacklisted.")

    expires_at = (
        datetime.now(timezone.utc) + timedelta(minutes=payload.duration_minutes)
        if payload.duration_minutes
        else None
    )
    entry = IPBlacklist(
        ip_address=payload.ip_address,
        reason=payload.reason.strip(),
        is_active=payload.is_active,
        expires_at=expires_at,
    )
    db.add(entry)
    db.flush()
    record_audit_log(
        db,
        user_id=current_user.id,
        action="IP_BLACKLIST_ADDED",
        target_type="IPBlacklist",
        target_id=entry.id,
        ip_address=get_client_ip(request),
        details={"ip": entry.ip_address, "reason": entry.reason, "temporary": bool(expires_at)},
    )
    db.commit()
    db.refresh(entry)
    return entry


@router.patch("/blacklist/{entry_id}", response_model=IPBlacklistResponse)
def update_blacklist_ip(
    entry_id: int,
    request: Request,
    payload: IPBlacklistUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    entry = db.query(IPBlacklist).filter(IPBlacklist.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blacklist entry not found.")
    if payload.ip_address is not None:
        entry.ip_address = payload.ip_address
    if payload.reason is not None:
        entry.reason = payload.reason.strip()
    if payload.is_active is not None:
        entry.is_active = payload.is_active
    if payload.duration_minutes is not None:
        entry.expires_at = (
            None
            if payload.duration_minutes == 0
            else datetime.now(timezone.utc) + timedelta(minutes=payload.duration_minutes)
        )
    record_audit_log(
        db,
        user_id=current_user.id,
        action="IP_BLACKLIST_UPDATED",
        target_type="IPBlacklist",
        target_id=entry.id,
        ip_address=get_client_ip(request),
        details={"ip": entry.ip_address, "is_active": entry.is_active},
    )
    db.commit()
    db.refresh(entry)
    return entry


@router.delete("/blacklist/{entry_id}")
def delete_blacklist_ip(
    entry_id: int,
    request: Request,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    entry = db.query(IPBlacklist).filter(IPBlacklist.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Blacklist entry not found.")
    ip = entry.ip_address
    db.delete(entry)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="IP_BLACKLIST_REMOVED",
        target_type="IPBlacklist",
        target_id=entry_id,
        ip_address=get_client_ip(request),
        details={"ip": ip},
    )
    db.commit()
    return {"detail": f"Removed {ip} from blacklist."}


@router.get("/ip-management/audit")
def list_ip_audit_history(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AuditLog)
        .filter(AuditLog.target_type.in_(["IPWhitelist", "IPBlacklist"]))
        .order_by(AuditLog.created_at.desc())
        .limit(40)
        .all()
    )
    return [
        {
            "id": r.id,
            "action": r.action,
            "target_type": r.target_type,
            "actor_id": r.user_id,
            "ip_address": r.ip_address,
            "details": r.details,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
