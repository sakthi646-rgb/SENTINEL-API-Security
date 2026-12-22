from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import get_client_ip, get_current_user, require_csrf_if_cookie_auth
from app.middleware.rate_limit_middleware import limiter
from app.models import AlertSeverity, PasswordResetToken, RefreshToken, User, UserRole
from app.security.csrf import CSRF_COOKIE_NAME, generate_csrf_token
from app.security.jwt_handler import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_opaque_token,
    hash_token,
)
from app.security.password import hash_password, validate_password_strength, verify_password
from app.services.alert_service import create_security_alert
from app.services.audit_service import record_audit_log
from app.schemas import (
    AuthTokenResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LogoutRequest,
    ProfileUpdateRequest,
    RefreshTokenRequest,
    ResetPasswordRequest,
    SessionInfoResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.utils.time_utils import ensure_utc

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _issue_session_tokens(
    db: Session,
    user: User,
    request: Request,
    response: Response,
) -> AuthTokenResponse:
    settings = get_settings()
    access_token = create_access_token(user.id, user.username, user.role.value)
    refresh_token, jti, expires_at = create_refresh_token(user.id)

    db.add(
        RefreshToken(
            token_hash=hash_token(refresh_token),
            jti=jti,
            user_id=user.id,
            user_agent=(request.headers.get("user-agent") or "")[:255],
            ip_address=get_client_ip(request),
            is_revoked=False,
            expires_at=expires_at,
        )
    )
    db.commit()

    response.set_cookie(
        key="sentinel_refresh_token",
        value=refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=generate_csrf_token(),
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )
    return AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=UserResponse.model_validate(user),
    )


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("3/minute")
def register_user(
    request: Request,
    response: Response,
    payload: UserRegisterRequest,
    db: Session = Depends(get_db),
):
    is_valid, err_msg = validate_password_strength(payload.password)
    if not is_valid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=err_msg)

    existing = (
        db.query(User)
        .filter(or_(User.email == payload.email.lower(), User.username == payload.username))
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or username already exists.",
        )

    # Public registration NEVER accepts administrator role assignment.
    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        username=payload.username.strip(),
        password_hash=hash_password(payload.password),
        role=UserRole.DEVELOPER,
        is_active=True,
    )
    db.add(user)
    db.flush()
    record_audit_log(
        db,
        user_id=user.id,
        action="USER_REGISTERED",
        target_type="User",
        target_id=user.id,
        ip_address=get_client_ip(request),
        details={"role": user.role.value},
    )
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=AuthTokenResponse)
@limiter.limit("5/minute")
def login_user(
    request: Request,
    response: Response,
    payload: UserLoginRequest,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    client_ip = get_client_ip(request)
    ident = payload.username_or_email.strip()

    user = (
        db.query(User)
        .filter(or_(User.username == ident, User.email == ident.lower()))
        .first()
    )
    if not user:
        create_security_alert(
            db,
            alert_type="Repeated Failed Login Attempts",
            severity=AlertSeverity.LOW,
            message=f"Failed login attempt for unknown identifier from {client_ip}",
            ip_address=client_ip,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")

    now = datetime.now(timezone.utc)
    locked_until = ensure_utc(user.locked_until)
    if locked_until and locked_until > now:
        remaining_sec = int((locked_until - now).total_seconds())
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail=f"Account temporarily locked due to failed logins. Retry in {max(1, remaining_sec // 60)} minute(s).",
        )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is deactivated.")

    if not verify_password(payload.password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.MAX_LOGIN_ATTEMPTS:
            user.locked_until = now + timedelta(minutes=settings.LOCKOUT_MINUTES)
            create_security_alert(
                db,
                alert_type="Repeated Failed Login Attempts",
                severity=AlertSeverity.HIGH,
                message=f"Account '{user.username}' locked for {settings.LOCKOUT_MINUTES}m after {user.failed_login_attempts} failed attempts from {client_ip}",
                ip_address=client_ip,
                user_id=user.id,
            )
        else:
            create_security_alert(
                db,
                alert_type="Repeated Failed Login Attempts",
                severity=AlertSeverity.MEDIUM,
                message=f"Failed password attempt #{user.failed_login_attempts} for '{user.username}' from {client_ip}",
                ip_address=client_ip,
                user_id=user.id,
            )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")

    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login = now
    record_audit_log(
        db,
        user_id=user.id,
        action="USER_LOGIN",
        target_type="User",
        target_id=user.id,
        ip_address=client_ip,
    )
    return _issue_session_tokens(db, user, request, response)


@router.post("/refresh", response_model=AuthTokenResponse, dependencies=[Depends(require_csrf_if_cookie_auth)])
def refresh_session(
    request: Request,
    response: Response,
    payload: Optional[RefreshTokenRequest] = None,
    sentinel_refresh_token: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    raw_refresh = (payload.refresh_token if payload else None) or sentinel_refresh_token
    if not raw_refresh:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token is required.")

    try:
        decoded = decode_token(raw_refresh, expected_type="refresh")
        user_id = int(decoded["sub"])
    except (ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token.")

    token_row = db.query(RefreshToken).filter(RefreshToken.token_hash == hash_token(raw_refresh)).first()
    now = datetime.now(timezone.utc)
    if not token_row or token_row.is_revoked or (ensure_utc(token_row.expires_at) or now) <= now:
        if token_row and token_row.is_revoked:
            # Refresh token reuse detected -> revoke all active sessions for safety
            db.query(RefreshToken).filter(RefreshToken.user_id == user_id).update({"is_revoked": True})
            create_security_alert(
                db,
                alert_type="Refresh Token Reuse Detected",
                severity=AlertSeverity.CRITICAL,
                message="Revoked all sessions after reuse of a rotated refresh token.",
                ip_address=get_client_ip(request),
                user_id=user_id,
            )
            db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token revoked or expired.")

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account inactive or missing.")

    # Rotate refresh token
    token_row.is_revoked = True
    return _issue_session_tokens(db, user, request, response)


@router.post("/logout", dependencies=[Depends(require_csrf_if_cookie_auth)])
def logout_user(
    request: Request,
    response: Response,
    payload: Optional[LogoutRequest] = None,
    sentinel_refresh_token: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    raw_refresh = (payload.refresh_token if payload else None) or sentinel_refresh_token
    if raw_refresh:
        token_row = db.query(RefreshToken).filter(RefreshToken.token_hash == hash_token(raw_refresh)).first()
        if token_row:
            token_row.is_revoked = True
            record_audit_log(
                db,
                user_id=token_row.user_id,
                action="USER_LOGOUT",
                target_type="RefreshToken",
                target_id=token_row.id,
                ip_address=get_client_ip(request),
            )
            db.commit()

    response.delete_cookie("sentinel_refresh_token")
    response.delete_cookie(CSRF_COOKIE_NAME)
    return {"detail": "Session logged out."}


@router.post("/forgot-password")
@limiter.limit("3/minute")
def forgot_password(
    request: Request,
    response: Response,
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    settings = get_settings()
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    response_body = {"detail": "If an account matches that email, a password reset link has been issued."}

    if user and user.is_active:
        raw_reset = generate_opaque_token(32)
        db.query(PasswordResetToken).filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.is_used.is_(False),
        ).update({"is_used": True})
        db.add(
            PasswordResetToken(
                token_hash=hash_token(raw_reset),
                user_id=user.id,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES),
            )
        )
        record_audit_log(
            db,
            user_id=user.id,
            action="PASSWORD_RESET_REQUESTED",
            target_type="User",
            target_id=user.id,
            ip_address=get_client_ip(request),
        )
        db.commit()
        if settings.DEBUG:
            response_body["dev_reset_token"] = raw_reset

    return response_body


@router.post("/reset-password")
def reset_password(
    request: Request,
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    is_valid, err = validate_password_strength(payload.new_password)
    if not is_valid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=err)

    token_row = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == hash_token(payload.token),
            PasswordResetToken.is_used.is_(False),
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    if not token_row or (ensure_utc(token_row.expires_at) or now) <= now:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset token is invalid or expired.")

    user = db.query(User).filter(User.id == token_row.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.password_hash = hash_password(payload.new_password)
    user.failed_login_attempts = 0
    user.locked_until = None
    token_row.is_used = True
    # Revoke active refresh tokens after password reset
    db.query(RefreshToken).filter(RefreshToken.user_id == user.id).update({"is_revoked": True})
    record_audit_log(
        db,
        user_id=user.id,
        action="PASSWORD_RESET_COMPLETED",
        target_type="User",
        target_id=user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    return {"detail": "Password has been reset successfully."}


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_me(
    request: Request,
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.email is not None:
        normalized = payload.email.lower().strip()
        conflict = db.query(User).filter(User.email == normalized, User.id != current_user.id).first()
        if conflict:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already in use.")
        current_user.email = normalized
    record_audit_log(
        db,
        user_id=current_user.id,
        action="PROFILE_UPDATED",
        target_type="User",
        target_id=current_user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/change-password")
def change_password(
    request: Request,
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    is_valid, err = validate_password_strength(payload.new_password)
    if not is_valid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=err)

    current_user.password_hash = hash_password(payload.new_password)
    record_audit_log(
        db,
        user_id=current_user.id,
        action="PASSWORD_CHANGED",
        target_type="User",
        target_id=current_user.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    return {"detail": "Password updated successfully."}


@router.get("/sessions", response_model=list[SessionInfoResponse])
def list_my_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    return (
        db.query(RefreshToken)
        .filter(
            RefreshToken.user_id == current_user.id,
            RefreshToken.is_revoked.is_(False),
            RefreshToken.expires_at > now,
        )
        .order_by(RefreshToken.created_at.desc())
        .all()
    )


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(RefreshToken)
        .filter(RefreshToken.id == session_id, RefreshToken.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    row.is_revoked = True
    record_audit_log(
        db,
        user_id=current_user.id,
        action="SESSION_REVOKED",
        target_type="RefreshToken",
        target_id=row.id,
        ip_address=get_client_ip(request),
    )
    db.commit()
    return {"detail": "Session revoked."}
