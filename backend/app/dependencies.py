from __future__ import annotations

from datetime import datetime, timezone
from typing import Callable, Optional

from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import APIKey, AlertSeverity, User, UserRole
from app.monitoring.metrics import BLOCKED_REQUESTS_TOTAL, RATE_LIMIT_VIOLATIONS_TOTAL
from app.security.api_key_crypto import hash_api_key
from app.security.csrf import verify_double_submit_csrf
from app.security.jwt_handler import decode_token
from app.services.alert_service import create_security_alert
from app.services.ip_service import check_ip_access
from app.services.rate_limit_service import increment_and_check_rate_limit, resolve_effective_limit
from app.utils.ip_utils import extract_client_ip
from app.utils.time_utils import ensure_utc

bearer_scheme = HTTPBearer(auto_error=False)


def get_client_ip(request: Request) -> str:
    settings = get_settings()
    return extract_client_ip(request, settings.trusted_proxy_list)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = decode_token(credentials.credentials, expected_type="access")
        user_id = int(payload["sub"])
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is disabled or no longer exists.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    def _checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions for this operation.",
            )
        return current_user

    return _checker


def require_csrf_if_cookie_auth(request: Request) -> None:
    """Enforce double-submit CSRF check whenever a session cookie is relied upon."""
    has_refresh_cookie = bool(request.cookies.get("sentinel_refresh_token"))
    auth_header = request.headers.get("Authorization", "")
    if has_refresh_cookie and not auth_header.startswith("Bearer "):
        if not verify_double_submit_csrf(request):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="CSRF validation failed.",
            )


def authenticate_gateway_api_key(
    request: Request,
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
    db: Session = Depends(get_db),
) -> APIKey:
    """Validate API key, permissions, expiration, IP rules, and atomic per-key rate limits."""
    client_ip = get_client_ip(request)
    is_allowed, block_reason, is_whitelisted = check_ip_access(db, client_ip)
    if not is_allowed:
        BLOCKED_REQUESTS_TOTAL.labels(reason="ip_blacklist").inc()
        create_security_alert(
            db,
            alert_type="Blocked IP Request",
            severity=AlertSeverity.HIGH,
            message=f"Rejected API gateway request from blacklisted IP {client_ip}: {block_reason}",
            ip_address=client_ip,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=block_reason or "IP address is blocked.")

    if not x_api_key:
        create_security_alert(
            db,
            alert_type="Unauthorized Access",
            severity=AlertSeverity.LOW,
            message=f"Missing X-API-Key header on {request.url.path}",
            ip_address=client_ip,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing X-API-Key header.")

    key_hash = hash_api_key(x_api_key.strip())
    api_key = db.query(APIKey).filter(APIKey.key_hash == key_hash).first()
    if api_key is None:
        BLOCKED_REQUESTS_TOTAL.labels(reason="invalid_api_key").inc()
        create_security_alert(
            db,
            alert_type="Invalid API Key",
            severity=AlertSeverity.MEDIUM,
            message=f"Rejected unrecognized API key on {request.url.path}",
            ip_address=client_ip,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key.")

    if not api_key.is_active:
        BLOCKED_REQUESTS_TOTAL.labels(reason="inactive_api_key").inc()
        create_security_alert(
            db,
            alert_type="Revoked API Key Used",
            severity=AlertSeverity.MEDIUM,
            message=f"Inactive/revoked API key {api_key.key_prefix} attempted on {request.url.path}",
            ip_address=client_ip,
            api_key_id=api_key.id,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="API key is inactive or revoked.")

    now = datetime.now(timezone.utc)
    exp = ensure_utc(api_key.expires_at)
    if exp is not None and exp <= now:
        BLOCKED_REQUESTS_TOTAL.labels(reason="expired_api_key").inc()
        create_security_alert(
            db,
            alert_type="Expired API Key",
            severity=AlertSeverity.MEDIUM,
            message=f"Expired API key {api_key.key_prefix} attempted on {request.url.path}",
            ip_address=client_ip,
            api_key_id=api_key.id,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="API key has expired.")

    request.state.api_key_id = api_key.id
    request.state.api_key_prefix = api_key.key_prefix

    if not is_whitelisted:
        limit, window_sec = resolve_effective_limit(
            db,
            endpoint=request.url.path,
            method=request.method,
            api_key_limit=api_key.rate_limit,
        )
        decision = increment_and_check_rate_limit(
            db,
            identifier=f"key:{api_key.id}",
            endpoint=request.url.path,
            method=request.method,
            limit=limit,
            window_seconds=window_sec,
        )
        request.state.rate_limit_decision = decision
        if not decision.allowed:
            RATE_LIMIT_VIOLATIONS_TOTAL.labels(scope="api_key").inc()
            BLOCKED_REQUESTS_TOTAL.labels(reason="rate_limit").inc()
            create_security_alert(
                db,
                alert_type="Rate Limit Exceeded",
                severity=AlertSeverity.HIGH,
                message=f"API key {api_key.key_prefix} exceeded {decision.limit}/{decision.window_seconds}s on {request.url.path}",
                ip_address=client_ip,
                api_key_id=api_key.id,
                user_id=api_key.user_id,
            )
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="API key rate limit exceeded.",
                headers={
                    "X-RateLimit-Limit": str(decision.limit),
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(decision.reset_epoch),
                    "Retry-After": str(decision.retry_after),
                },
            )

    api_key.last_used_at = now
    db.commit()
    return api_key
