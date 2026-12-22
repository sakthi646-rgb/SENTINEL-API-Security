from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from slowapi.errors import RateLimitExceeded

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.middleware.rate_limit_middleware import limiter, rate_limit_exceeded_handler
from app.middleware.security_middleware import SentinelSecurityMiddleware
from app.models import User, UserRole
from app.monitoring.metrics import render_prometheus_metrics
from app.routers import api_keys, auth, demo, ip_management, monitoring, rate_limits, security, settings_router, users
from app.security.jwt_handler import decode_token
from app.services.seed_service import ensure_baseline_defaults

_optional_bearer = HTTPBearer(auto_error=False)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ensure_baseline_defaults(db)
    finally:
        db.close()
    yield


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="SENTINEL — API Security & Rate Limiting System",
        description="Centralized enterprise API gateway security, key lifecycle, atomic rate limiting, threat inspection, and real-time telemetry platform.",
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)

    app.add_middleware(SentinelSecurityMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-API-Key", "X-CSRF-Token", "X-Metrics-Token"],
        expose_headers=["X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset", "Retry-After"],
    )

    prefix = settings.API_V1_PREFIX
    app.include_router(auth.router, prefix=prefix)
    app.include_router(api_keys.router, prefix=prefix)
    app.include_router(rate_limits.router, prefix=prefix)
    app.include_router(security.router, prefix=prefix)
    app.include_router(ip_management.router, prefix=prefix)
    app.include_router(monitoring.router, prefix=prefix)
    app.include_router(users.router, prefix=prefix)
    app.include_router(settings_router.router, prefix=prefix)
    app.include_router(demo.router, prefix=prefix)

    @app.get("/metrics", include_in_schema=False)
    def prometheus_metrics(
        x_metrics_token: str | None = Header(default=None, alias="X-Metrics-Token"),
        credentials: HTTPAuthorizationCredentials | None = Depends(_optional_bearer),
    ):
        authorized = False
        if settings.METRICS_API_TOKEN and x_metrics_token == settings.METRICS_API_TOKEN:
            authorized = True
        elif credentials and credentials.credentials:
            try:
                payload = decode_token(credentials.credentials, expected_type="access")
                db = SessionLocal()
                try:
                    user = db.query(User).filter(User.id == int(payload["sub"]), User.is_active.is_(True)).first()
                    if user and user.role == UserRole.ADMIN:
                        authorized = True
                finally:
                    db.close()
            except Exception:
                authorized = False
        elif not settings.METRICS_API_TOKEN and settings.DEBUG:
            authorized = True

        if not authorized:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Metrics endpoint requires ADMIN bearer token or configured X-Metrics-Token.",
            )
        content, ctype = render_prometheus_metrics()
        return Response(content=content, media_type=ctype)

    return app


app = create_app()
