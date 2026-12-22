from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings
from app.database import SessionLocal
from app.models import AlertSeverity, SecurityRule
from app.monitoring.logger import sentinel_logger
from app.monitoring.metrics import ACTIVE_REQUESTS, BLOCKED_REQUESTS_TOTAL, RATE_LIMIT_VIOLATIONS_TOTAL, record_http_metrics
from app.monitoring.ws_manager import ws_manager
from app.security.api_key_crypto import hash_api_key
from app.security.threat_detector import inspect_payload, sanitize_dict
from app.services.alert_service import create_security_alert
from app.services.ip_service import check_ip_access
from app.services.monitoring_service import record_request_and_usage
from app.services.rate_limit_service import increment_and_check_rate_limit, resolve_effective_limit
from app.utils.ip_utils import extract_client_ip

_ALLOWED_CONTENT_PREFIXES = (
    "application/json",
    "multipart/form-data",
    "application/x-www-form-urlencoded",
)


def _apply_security_headers(response: Response) -> Response:
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    response.headers.setdefault("X-XSS-Protection", "0")
    return response


class SentinelSecurityMiddleware(BaseHTTPMiddleware):
    """Centralized request validation, IP filtering, threat detection, logging & telemetry."""

    async def dispatch(self, request: Request, call_next) -> Response:
        settings = get_settings()
        path = request.url.path
        method = request.method.upper()
        client_ip = extract_client_ip(request, settings.trusted_proxy_list)
        request.state.client_ip = client_ip

        if method == "OPTIONS":
            resp = await call_next(request)
            return _apply_security_headers(resp)

        ACTIVE_REQUESTS.inc()
        start = time.perf_counter()

        raw_body = b""
        parsed_body: Optional[dict[str, Any]] = None
        threat_found = False
        threat_type: Optional[str] = None
        rate_decision = None

        try:
            # 1. Request body size check
            content_length = request.headers.get("content-length")
            if content_length:
                try:
                    if int(content_length) > settings.MAX_REQUEST_BODY_BYTES:
                        BLOCKED_REQUESTS_TOTAL.labels(reason="payload_too_large").inc()
                        return _apply_security_headers(
                            JSONResponse(status_code=413, content={"detail": "Request payload exceeds 1 MB limit."})
                        )
                except ValueError:
                    pass

            # 2. Content-Type validation for mutating methods
            if method in ("POST", "PUT", "PATCH"):
                ctype = (request.headers.get("content-type") or "").lower()
                raw_body = await request.body()

                async def _replay_receive():
                    return {"type": "http.request", "body": raw_body, "more_body": False}

                request._receive = _replay_receive
                if len(raw_body) > settings.MAX_REQUEST_BODY_BYTES:
                    BLOCKED_REQUESTS_TOTAL.labels(reason="payload_too_large").inc()
                    return _apply_security_headers(
                        JSONResponse(status_code=413, content={"detail": "Request payload exceeds 1 MB limit."})
                    )
                if raw_body and not any(ctype.startswith(p) for p in _ALLOWED_CONTENT_PREFIXES):
                    return _apply_security_headers(
                        JSONResponse(status_code=415, content={"detail": "Unsupported Content-Type."})
                    )
                if raw_body and "application/json" in ctype:
                    try:
                        obj = json.loads(raw_body.decode("utf-8", errors="ignore"))
                        if isinstance(obj, dict):
                            parsed_body = obj
                        else:
                            parsed_body = {"payload": obj}
                    except Exception:
                        parsed_body = {"raw_malformed": True}

            # 3. Skip deep DB WAF inspection on /docs, /openapi.json, /metrics, static
            is_api_route = path.startswith(settings.API_V1_PREFIX)
            skip_waf = (
                not is_api_route
                or path.startswith("/api/v1/security-rules")
                or path.startswith("/api/v1/health")
                or path.startswith("/api/v1/ws")
            )

            if is_api_route:
                db = SessionLocal()
                try:
                    # IP Blacklist / Whitelist check
                    is_allowed, reason, is_whitelisted = check_ip_access(db, client_ip)
                    if not is_allowed:
                        BLOCKED_REQUESTS_TOTAL.labels(reason="ip_blacklist").inc()
                        create_security_alert(
                            db,
                            alert_type="Blocked IP Request",
                            severity=AlertSeverity.HIGH,
                            message=f"Blocked {method} {path} from blacklisted IP {client_ip}: {reason}",
                            ip_address=client_ip,
                        )
                        elapsed_ms = (time.perf_counter() - start) * 1000.0
                        log_row = record_request_and_usage(
                            db,
                            api_key_id=None,
                            endpoint=path,
                            method=method,
                            ip_address=client_ip,
                            user_agent=request.headers.get("user-agent", ""),
                            status_code=403,
                            response_time_ms=elapsed_ms,
                            request_data=parsed_body,
                            is_threat=True,
                            threat_type="BlacklistedIP",
                        )
                        db.commit()
                        await self._emit_ws(log_row, None, None, "Blocked (IP)")
                        return _apply_security_headers(
                            JSONResponse(status_code=403, content={"detail": f"Access denied: {reason}"})
                        )

                    # Persistent atomic per-IP / per-endpoint rate limit check for /api/v1/* (if not whitelisted)
                    if not is_whitelisted and not path.startswith("/api/v1/ws"):
                        limit, window_sec = resolve_effective_limit(
                            db,
                            endpoint=path,
                            method=method,
                            default_limit=100,
                            default_window=60,
                        )
                        rl_id = f"ip:{client_ip}"
                        rate_decision = increment_and_check_rate_limit(
                            db,
                            identifier=rl_id,
                            endpoint=path,
                            method=method,
                            limit=limit,
                            window_seconds=window_sec,
                        )
                        request.state.rate_limit_decision = rate_decision
                        if not rate_decision.allowed:
                            RATE_LIMIT_VIOLATIONS_TOTAL.labels(scope="ip_endpoint").inc()
                            BLOCKED_REQUESTS_TOTAL.labels(reason="rate_limit").inc()
                            create_security_alert(
                                db,
                                alert_type="Rate Limit Exceeded",
                                severity=AlertSeverity.MEDIUM,
                                message=f"IP {client_ip} exceeded {rate_decision.limit}/{rate_decision.window_seconds}s on {method} {path}",
                                ip_address=client_ip,
                            )
                            elapsed_ms = (time.perf_counter() - start) * 1000.0
                            log_row = record_request_and_usage(
                                db,
                                api_key_id=None,
                                endpoint=path,
                                method=method,
                                ip_address=client_ip,
                                user_agent=request.headers.get("user-agent", ""),
                                status_code=429,
                                response_time_ms=elapsed_ms,
                                request_data=parsed_body,
                                is_threat=False,
                                threat_type="RateLimit",
                            )
                            db.commit()
                            await self._emit_ws(log_row, None, None, "Blocked (429)")
                            return _apply_security_headers(
                                JSONResponse(
                                    status_code=429,
                                    content={"detail": "Rate limit exceeded. Try again later."},
                                    headers={
                                        "X-RateLimit-Limit": str(rate_decision.limit),
                                        "X-RateLimit-Remaining": "0",
                                        "X-RateLimit-Reset": str(rate_decision.reset_epoch),
                                        "Retry-After": str(rate_decision.retry_after),
                                    },
                                )
                            )

                    # Threat Inspection across query params + decoded body (zero-trust: even whitelisted IPs undergo WAF inspection)
                    if not skip_waf:
                        custom_rules = db.query(SecurityRule).filter(SecurityRule.is_active.is_(True)).all()
                        inspect_text = f"{request.url.query} {raw_body.decode('utf-8', errors='ignore')[:4096]}"
                        finding = inspect_payload(inspect_text, custom_rules=custom_rules)
                        if finding.detected:
                            threat_found = True
                            threat_type = finding.threat_type
                            sev_enum = AlertSeverity(finding.severity) if finding.severity in ("Low", "Medium", "High", "Critical") else AlertSeverity.HIGH
                            create_security_alert(
                                db,
                                alert_type=f"Input Validation Threat ({finding.threat_type})",
                                severity=sev_enum,
                                message=f"{finding.rule_name or finding.threat_type} detected on {method} {path} from {client_ip}",
                                ip_address=client_ip,
                            )
                            if finding.action == "Block":
                                BLOCKED_REQUESTS_TOTAL.labels(reason=f"threat_{finding.threat_type}").inc()
                                elapsed_ms = (time.perf_counter() - start) * 1000.0
                                log_row = record_request_and_usage(
                                    db,
                                    api_key_id=None,
                                    endpoint=path,
                                    method=method,
                                    ip_address=client_ip,
                                    user_agent=request.headers.get("user-agent", ""),
                                    status_code=403,
                                    response_time_ms=elapsed_ms,
                                    request_data=parsed_body,
                                    is_threat=True,
                                    threat_type=threat_type,
                                )
                                db.commit()
                                await self._emit_ws(log_row, None, None, f"Blocked ({threat_type})")
                                return _apply_security_headers(
                                    JSONResponse(
                                        status_code=403,
                                        content={"detail": f"Request blocked by SENTINEL firewall ({finding.threat_type})."},
                                    )
                                )
                            db.commit()
                finally:
                    db.close()

            response = await call_next(request)
            elapsed_ms = (time.perf_counter() - start) * 1000.0

            # Attach RateLimit headers when available
            active_decision = getattr(request.state, "rate_limit_decision", None) or rate_decision
            if active_decision is not None:
                response.headers["X-RateLimit-Limit"] = str(active_decision.limit)
                response.headers["X-RateLimit-Remaining"] = str(active_decision.remaining)
                response.headers["X-RateLimit-Reset"] = str(active_decision.reset_epoch)
                if active_decision.retry_after > 0:
                    response.headers["Retry-After"] = str(active_decision.retry_after)

            if is_api_route and not path.startswith("/api/v1/health") and not path.startswith("/api/v1/ws"):
                self._log_completed_request(
                    request=request,
                    path=path,
                    method=method,
                    client_ip=client_ip,
                    status_code=response.status_code,
                    elapsed_ms=elapsed_ms,
                    parsed_body=parsed_body,
                    threat_found=threat_found,
                    threat_type=threat_type,
                    rate_decision=active_decision,
                )

            record_http_metrics(method, path, response.status_code, elapsed_ms / 1000.0)
            return _apply_security_headers(response)
        finally:
            ACTIVE_REQUESTS.dec()

    def _log_completed_request(
        self,
        *,
        request: Request,
        path: str,
        method: str,
        client_ip: str,
        status_code: int,
        elapsed_ms: float,
        parsed_body: Optional[dict[str, Any]],
        threat_found: bool,
        threat_type: Optional[str],
        rate_decision: Any,
    ) -> None:
        # Skip meta-polling log queries from recursively inflating request logs infinitely,
        # or keep /logs out? Wait: only skip polling GET /api/v1/logs & /api/v1/dashboard/stats
        # if needed? Actually keeping them skipped or logging everything? Let's skip high-frequency
        # dashboard polling endpoints (/dashboard/stats, /logs, /analytics, /alerts) from generating recursive log noise,
        # while recording all auth, keys, rate-limits, rules, whitelist, blacklist, users, settings, demo gateway!
        if path in ("/api/v1/logs", "/api/v1/dashboard/stats", "/api/v1/analytics") and method == "GET":
            return

        api_key_id = getattr(request.state, "api_key_id", None)
        api_key_prefix = getattr(request.state, "api_key_prefix", None)
        user_id = getattr(request.state, "user_id", None)

        db = SessionLocal()
        try:
            if api_key_id is None:
                raw_k = request.headers.get("X-API-Key")
                if raw_k:
                    from app.models import APIKey

                    key_obj = db.query(APIKey).filter(APIKey.key_hash == hash_api_key(raw_k.strip())).first()
                    if key_obj:
                        api_key_id = key_obj.id
                        api_key_prefix = key_obj.key_prefix
                        user_id = key_obj.user_id

            row = record_request_and_usage(
                db,
                api_key_id=api_key_id,
                endpoint=path,
                method=method,
                ip_address=client_ip,
                user_agent=request.headers.get("user-agent", ""),
                status_code=status_code,
                response_time_ms=elapsed_ms,
                request_data=sanitize_dict(parsed_body) if parsed_body else None,
                is_threat=threat_found,
                threat_type=threat_type,
            )
            db.commit()

            rl_status = "OK"
            if rate_decision is not None:
                rl_status = f"{rate_decision.current_count}/{rate_decision.limit}"
                if not rate_decision.allowed:
                    rl_status = "Exceeded"

            import asyncio

            asyncio.create_task(self._emit_ws(row, api_key_prefix, user_id, rl_status))
        except Exception as exc:
            sentinel_logger.warning("Telemetry write skipped: %s", exc)
            db.rollback()
        finally:
            db.close()

    @staticmethod
    async def _emit_ws(log_row, api_key_prefix: Optional[str], user_id: Optional[int], rl_status: str) -> None:
        event = {
            "id": log_row.id,
            "created_at": log_row.created_at.isoformat() if log_row.created_at else datetime.now(timezone.utc).isoformat(),
            "method": log_row.method,
            "endpoint": log_row.endpoint,
            "ip_address": log_row.ip_address,
            "status_code": log_row.status_code,
            "response_time": log_row.response_time,
            "api_key_id": log_row.api_key_id,
            "api_key_prefix": api_key_prefix,
            "user_id": user_id,
            "is_threat": log_row.is_threat,
            "threat_type": log_row.threat_type,
            "rate_limit_status": rl_status,
            "request_data": log_row.request_data,
        }
        await ws_manager.broadcast(event)
