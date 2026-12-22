from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status

from app.dependencies import authenticate_gateway_api_key
from app.models import APIKey
from app.schemas import DemoEchoPayload

router = APIRouter(prefix="/demo", tags=["Protected Demo Gateway"])


def _require_permission(api_key: APIKey, perm: str) -> None:
    perms = set(api_key.permissions or [])
    if "*" in perms or perm in perms:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=f"API key lacks required '{perm}' permission.",
    )


@router.get("/data")
def protected_demo_data(api_key: APIKey = Depends(authenticate_gateway_api_key)):
    _require_permission(api_key, "demo:read")
    return {
        "status": "authorized",
        "key_name": api_key.name,
        "key_prefix": api_key.key_prefix,
        "rate_limit": api_key.rate_limit,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "telemetry": {
            "gateway_node": "sentinel-edge-01",
            "policy_engine": "active",
            "inspected": True,
        },
    }


@router.post("/echo")
def protected_demo_echo(
    payload: DemoEchoPayload,
    api_key: APIKey = Depends(authenticate_gateway_api_key),
):
    _require_permission(api_key, "demo:write")
    return {
        "status": "accepted",
        "key_prefix": api_key.key_prefix,
        "echo": payload.message,
        "tag": payload.tag,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/sensitive")
def protected_demo_sensitive(
    payload: DemoEchoPayload,
    api_key: APIKey = Depends(authenticate_gateway_api_key),
):
    _require_permission(api_key, "demo:write")
    return {
        "status": "sensitive_action_verified",
        "key_prefix": api_key.key_prefix,
        "audit_ref": payload.tag,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
