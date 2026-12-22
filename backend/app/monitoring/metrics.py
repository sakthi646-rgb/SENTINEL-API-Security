from __future__ import annotations

from prometheus_client import Counter, Gauge, Histogram, generate_latest, CONTENT_TYPE_LATEST

# Bounded, low-cardinality labels only — never include user_id, api_key, or raw IP addresses.
HTTP_REQUESTS_TOTAL = Counter(
    "sentinel_http_requests_total",
    "Total HTTP requests processed by SENTINEL",
    ["method", "route_group", "status_class"],
)

HTTP_REQUEST_DURATION = Histogram(
    "sentinel_http_request_duration_seconds",
    "HTTP request latency distribution in seconds",
    ["method", "route_group"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0),
)

ACTIVE_REQUESTS = Gauge(
    "sentinel_active_requests",
    "Currently in-flight HTTP requests",
)

FAILED_REQUESTS_TOTAL = Counter(
    "sentinel_failed_requests_total",
    "Total failed HTTP requests (4xx/5xx)",
    ["route_group", "status_class"],
)

BLOCKED_REQUESTS_TOTAL = Counter(
    "sentinel_blocked_requests_total",
    "Total requests blocked by IP blacklist, rate limit, or security shield",
    ["reason"],
)

RATE_LIMIT_VIOLATIONS_TOTAL = Counter(
    "sentinel_rate_limit_violations_total",
    "Total rate limit threshold violations",
    ["scope"],
)

SECURITY_ALERTS_TOTAL = Counter(
    "sentinel_security_alerts_total",
    "Total security alerts generated",
    ["severity"],
)


def classify_route_group(path: str) -> str:
    if path.startswith("/api/v1/auth"):
        return "auth"
    if path.startswith("/api/v1/keys"):
        return "keys"
    if path.startswith("/api/v1/rate-limits"):
        return "rate_limits"
    if path.startswith("/api/v1/alerts") or path.startswith("/api/v1/security-rules"):
        return "security"
    if path.startswith("/api/v1/whitelist") or path.startswith("/api/v1/blacklist"):
        return "ip_management"
    if path.startswith("/api/v1/demo"):
        return "demo_gateway"
    if path.startswith("/api/v1"):
        return "api_v1"
    if path.startswith("/metrics"):
        return "metrics"
    return "other"


def record_http_metrics(method: str, path: str, status_code: int, duration_seconds: float) -> None:
    route_group = classify_route_group(path)
    status_class = f"{status_code // 100}xx"
    HTTP_REQUESTS_TOTAL.labels(method=method, route_group=route_group, status_class=status_class).inc()
    HTTP_REQUEST_DURATION.labels(method=method, route_group=route_group).observe(duration_seconds)
    if status_code >= 400:
        FAILED_REQUESTS_TOTAL.labels(route_group=route_group, status_class=status_class).inc()


def render_prometheus_metrics() -> tuple[bytes, str]:
    return generate_latest(), CONTENT_TYPE_LATEST
