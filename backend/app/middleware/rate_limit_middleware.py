from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded

from app.config import get_settings
from app.monitoring.metrics import BLOCKED_REQUESTS_TOTAL, RATE_LIMIT_VIOLATIONS_TOTAL
from app.utils.ip_utils import extract_client_ip


def slowapi_key_func(request: Request) -> str:
    settings = get_settings()
    ip = extract_client_ip(request, settings.trusted_proxy_list)
    api_key_hdr = request.headers.get("X-API-Key")
    if api_key_hdr:
        return f"{ip}:{api_key_hdr[:14]}"
    return ip


limiter = Limiter(
    key_func=slowapi_key_func,
    default_limits=["100/minute"],
    headers_enabled=True,
)


async def rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    RATE_LIMIT_VIOLATIONS_TOTAL.labels(scope="slowapi").inc()
    BLOCKED_REQUESTS_TOTAL.labels(reason="rate_limit").inc()
    headers = {
        "X-RateLimit-Limit": getattr(exc, "limit", "100"),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": "60",
        "Retry-After": "60",
    }
    return JSONResponse(
        status_code=429,
        content={"detail": f"Rate limit exceeded: {exc.detail}"},
        headers=headers,
    )
