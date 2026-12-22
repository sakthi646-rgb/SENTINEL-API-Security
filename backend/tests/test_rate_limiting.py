from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from app.models import RateLimitRecord, SecurityAlert


def test_rate_limit_rule_crud_and_headers_and_429(client, admin_headers, dev_headers):
    # Admin configures low limit for demo endpoint rule
    key_res = client.post(
        "/api/v1/keys",
        headers=dev_headers,
        json={"name": "Throttle Probe Key", "permissions": ["demo:read"], "rate_limit": 3},
    )
    raw_key = key_res.json()["raw_key"]

    for i in range(3):
        r = client.get("/api/v1/demo/data", headers={"X-API-Key": raw_key})
        assert r.status_code == 200
        assert "X-RateLimit-Limit" in r.headers
        assert "X-RateLimit-Remaining" in r.headers
        assert "X-RateLimit-Reset" in r.headers

    blocked = client.get("/api/v1/demo/data", headers={"X-API-Key": raw_key})
    assert blocked.status_code == 429
    assert blocked.headers["X-RateLimit-Remaining"] == "0"
    assert "Retry-After" in blocked.headers


def test_rate_limit_rule_management_and_usage_buckets(client, admin_headers):
    created = client.post(
        "/api/v1/rate-limits",
        headers=admin_headers,
        json={"endpoint": "/api/v1/custom-probe", "method": "GET", "limit": 15, "time_window": 60, "is_active": True},
    )
    assert created.status_code == 201
    rid = created.json()["id"]

    upd = client.patch(f"/api/v1/rate-limits/{rid}", headers=admin_headers, json={"limit": 25})
    assert upd.status_code == 200
    assert upd.json()["limit"] == 25

    usage = client.get("/api/v1/rate-limits/usage", headers=admin_headers)
    assert usage.status_code == 200
    assert "buckets" in usage.json()

    deleted = client.delete(f"/api/v1/rate-limits/{rid}", headers=admin_headers)
    assert deleted.status_code == 200


def test_concurrent_rate_limit_atomic_counters(client, dev_headers, db_session):
    key_res = client.post(
        "/api/v1/keys",
        headers=dev_headers,
        json={"name": "Concurrent Key", "permissions": ["demo:read"], "rate_limit": 4},
    )
    raw_key = key_res.json()["raw_key"]

    def _hit(_i):
        return client.get("/api/v1/demo/data", headers={"X-API-Key": raw_key}).status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(_hit, range(7)))

    assert statuses.count(200) == 4
    assert statuses.count(429) == 3
    alerts = db_session.query(SecurityAlert).filter(SecurityAlert.alert_type == "Rate Limit Exceeded").all()
    assert len(alerts) >= 1
    assert db_session.query(RateLimitRecord).count() >= 1
