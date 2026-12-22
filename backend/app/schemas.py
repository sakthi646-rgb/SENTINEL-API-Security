from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import AlertSeverity, RuleAction, SecurityRuleType, UserRole
from app.utils.ip_utils import validate_ip_address


# ---------------- Authentication & User ----------------

class UserRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(..., min_length=8, max_length=128)


class UserLoginRequest(BaseModel):
    username_or_email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    refresh_token: Optional[str] = None


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=255)
    new_password: str = Field(..., min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    email: Optional[EmailStr] = None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    username: str
    role: UserRole
    is_active: bool
    failed_login_attempts: int
    locked_until: Optional[datetime] = None
    last_login: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


class SessionInfoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    jti: str
    user_agent: str
    ip_address: str
    is_revoked: bool
    expires_at: datetime
    created_at: datetime


class AdminUserCreateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole = UserRole.DEVELOPER
    is_active: bool = True


class AdminUserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None
    unlock_account: Optional[bool] = None


# ---------------- API Keys ----------------

class APIKeyCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    permissions: List[str] = Field(default_factory=lambda: ["demo:read"])
    rate_limit: int = Field(default=100, ge=1, le=100000)
    expires_in_days: Optional[int] = Field(default=90, ge=1, le=3650)


class APIKeyUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    permissions: Optional[List[str]] = None
    rate_limit: Optional[int] = Field(None, ge=1, le=100000)
    is_active: Optional[bool] = None
    expires_in_days: Optional[int] = Field(None, ge=1, le=3650)


class APIKeyResponse(BaseModel):
    id: int
    name: str
    key_prefix: str
    masked_key: str
    user_id: int
    owner_username: Optional[str] = None
    permissions: List[str]
    rate_limit: int
    is_active: bool
    expires_at: Optional[datetime] = None
    last_used_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class APIKeyCreateResponse(APIKeyResponse):
    raw_key: str


# ---------------- Rate Limiting ----------------

class RateLimitRuleCreate(BaseModel):
    endpoint: str = Field(..., min_length=1, max_length=255)
    method: str = Field(default="ALL", pattern=r"^(ALL|GET|POST|PUT|PATCH|DELETE)$")
    limit: int = Field(..., ge=1, le=1000000)
    time_window: int = Field(default=60, ge=1, le=86400)
    is_active: bool = True


class RateLimitRuleUpdate(BaseModel):
    endpoint: Optional[str] = Field(None, min_length=1, max_length=255)
    method: Optional[str] = Field(None, pattern=r"^(ALL|GET|POST|PUT|PATCH|DELETE)$")
    limit: Optional[int] = Field(None, ge=1, le=1000000)
    time_window: Optional[int] = Field(None, ge=1, le=86400)
    is_active: Optional[bool] = None


class RateLimitRuleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    endpoint: str
    method: str
    limit: int
    time_window: int
    is_active: bool
    created_at: datetime
    updated_at: datetime


# ---------------- IP Management ----------------

class IPWhitelistCreate(BaseModel):
    ip_address: str = Field(..., min_length=3, max_length=64)
    description: str = Field(default="", max_length=255)
    is_active: bool = True

    @field_validator("ip_address")
    @classmethod
    def check_ip(cls, v: str) -> str:
        return validate_ip_address(v)


class IPWhitelistUpdate(BaseModel):
    ip_address: Optional[str] = Field(None, min_length=3, max_length=64)
    description: Optional[str] = Field(None, max_length=255)
    is_active: Optional[bool] = None

    @field_validator("ip_address")
    @classmethod
    def check_ip(cls, v: Optional[str]) -> Optional[str]:
        return validate_ip_address(v) if v is not None else None


class IPWhitelistResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ip_address: str
    description: str
    is_active: bool
    created_at: datetime
    updated_at: datetime


class IPBlacklistCreate(BaseModel):
    ip_address: str = Field(..., min_length=3, max_length=64)
    reason: str = Field(..., min_length=2, max_length=255)
    is_active: bool = True
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=525600)

    @field_validator("ip_address")
    @classmethod
    def check_ip(cls, v: str) -> str:
        return validate_ip_address(v)


class IPBlacklistUpdate(BaseModel):
    ip_address: Optional[str] = Field(None, min_length=3, max_length=64)
    reason: Optional[str] = Field(None, min_length=2, max_length=255)
    is_active: Optional[bool] = None
    duration_minutes: Optional[int] = Field(None, ge=0, le=525600)

    @field_validator("ip_address")
    @classmethod
    def check_ip(cls, v: Optional[str]) -> Optional[str]:
        return validate_ip_address(v) if v is not None else None


class IPBlacklistResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ip_address: str
    reason: str
    is_active: bool
    expires_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


# ---------------- Security Rules & Alerts ----------------

class SecurityRuleCreate(BaseModel):
    rule_name: str = Field(..., min_length=3, max_length=120)
    rule_type: SecurityRuleType
    pattern: str = Field(..., min_length=1, max_length=256)
    action: RuleAction = RuleAction.BLOCK
    severity: AlertSeverity = AlertSeverity.HIGH
    is_active: bool = True


class SecurityRuleUpdate(BaseModel):
    rule_name: Optional[str] = Field(None, min_length=3, max_length=120)
    rule_type: Optional[SecurityRuleType] = None
    pattern: Optional[str] = Field(None, min_length=1, max_length=256)
    action: Optional[RuleAction] = None
    severity: Optional[AlertSeverity] = None
    is_active: Optional[bool] = None


class SecurityRuleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    rule_name: str
    rule_type: SecurityRuleType
    pattern: str
    action: RuleAction
    is_active: bool
    severity: AlertSeverity
    created_at: datetime
    updated_at: datetime


class SecurityAlertResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    alert_type: str
    severity: AlertSeverity
    message: str
    ip_address: Optional[str] = None
    user_id: Optional[int] = None
    api_key_id: Optional[int] = None
    is_resolved: bool
    resolved_at: Optional[datetime] = None
    created_at: datetime


class RequestLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    api_key_id: Optional[int] = None
    api_key_prefix: Optional[str] = None
    endpoint: str
    method: str
    ip_address: str
    user_agent: str
    status_code: int
    response_time: float
    request_data: Optional[dict[str, Any]] = None
    response_data: Optional[dict[str, Any]] = None
    is_threat: bool
    threat_type: Optional[str] = None
    created_at: datetime


# ---------------- Settings & Demo ----------------

class SystemSettingsUpdate(BaseModel):
    global_rate_limit_rpm: Optional[int] = Field(None, ge=10, le=100000)
    login_rate_limit_rpm: Optional[int] = Field(None, ge=1, le=500)
    max_failed_login_attempts: Optional[int] = Field(None, ge=3, le=20)
    lockout_minutes: Optional[int] = Field(None, ge=1, le=1440)
    log_retention_days: Optional[int] = Field(None, ge=1, le=365)
    strict_validation_enabled: Optional[bool] = None
    auto_blacklist_on_critical: Optional[bool] = None
    csrf_enforcement_enabled: Optional[bool] = None


class DemoEchoPayload(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    tag: Optional[str] = Field(default="gateway-test", max_length=64)
