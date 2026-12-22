from __future__ import annotations

from app.models import AlertSeverity
from app.services.alert_service import create_security_alert


def test_dashboard_analytics_exports_alerts_metrics_and_websocket(
    client, admin_headers, dev_headers, viewer_headers, db_session
):
    # Generate real API traffic
    k_res = client.post(
        "/api/v1/keys",
        headers=dev_headers,
        json={"name": "Telemetry Key", "permissions": ["demo:read", "demo:write"], "rate_limit": 100},
    )
    raw_key = k_res.json()["raw_key"]
    client.get("/api/v1/demo/data", headers={"X-API-Key": raw_key})
    client.post("/api/v1/demo/echo", headers={"X-API-Key": raw_key}, json={"message": "' OR 1=1 --"})

    # Health check returns 200 + initialized string
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["status"] == "Security System Initialized"

    # Dashboard stats reflect real logged traffic
    dash = client.get("/api/v1/dashboard/stats?range=24h", headers=admin_headers)
    assert dash.status_code == 200
    cards = dash.json()["cards"]
    assert cards["total_requests"] >= 2
    assert cards["detected_threats"] >= 1
    assert cards["active_api_keys"] >= 1

    # Duplicate alert suppression check
    a1 = create_security_alert(
        db_session,
        alert_type="Suspicious Request",
        severity=AlertSeverity.MEDIUM,
        message="First probe",
        ip_address="192.0.2.55",
    )
    a2 = create_security_alert(
        db_session,
        alert_type="Suspicious Request",
        severity=AlertSeverity.HIGH,
        message="Escalated probe",
        ip_address="192.0.2.55",
    )
    db_session.commit()
    assert a1.id == a2.id
    assert a2.severity == AlertSeverity.HIGH

    # Resolve and reopen alert
    res_alert = client.patch(f"/api/v1/alerts/{a1.id}/resolve", headers=admin_headers)
    assert res_alert.status_code == 200
    assert res_alert.json()["is_resolved"] is True
    reopen_alert = client.patch(f"/api/v1/alerts/{a1.id}/reopen", headers=admin_headers)
    assert reopen_alert.status_code == 200
    assert reopen_alert.json()["is_resolved"] is False

    # Logs CSV + Analytics CSV & PDF export
    logs_csv = client.get("/api/v1/logs/export", headers=admin_headers)
    assert logs_csv.status_code == 200
    assert "text/csv" in logs_csv.headers["content-type"]

    ana_csv = client.get("/api/v1/analytics/export/csv?period=monthly", headers=admin_headers)
    assert ana_csv.status_code == 200

    ana_pdf = client.get("/api/v1/analytics/export/pdf?period=monthly", headers=admin_headers)
    assert ana_pdf.status_code == 200
    assert ana_pdf.content.startswith(b"%PDF")

    # Viewer cannot mutate settings or view user admin list
    assert client.get("/api/v1/users", headers=viewer_headers).status_code == 403
    assert client.patch("/api/v1/settings", headers=viewer_headers, json={"lockout_minutes": 5}).status_code == 403

    # Settings update works for admin
    upd_set = client.patch("/api/v1/settings", headers=admin_headers, json={"lockout_minutes": 20})
    assert upd_set.status_code == 200
    assert upd_set.json()["settings"]["lockout_minutes"] == 20

    # Metrics endpoint requires auth
    assert client.get("/metrics").status_code == 401
    m_res = client.get("/metrics", headers={"X-Metrics-Token": "pytest-metrics-token"})
    assert m_res.status_code == 200
    assert "sentinel_http_requests_total" in m_res.text

    # WebSocket rejects unauthenticated connections and streams live events + heartbeat
    import pytest
    with pytest.raises(Exception):
        with client.websocket_connect("/api/v1/ws/monitoring"):
            pass

    with client.websocket_connect("/api/v1/ws/monitoring?token=" + admin_headers["Authorization"].split(" ")[1]) as ws:
        ws.send_text("ping")
        seen_types = set()
        for _ in range(40):
            msg = ws.receive_json()
            seen_types.add(msg["type"])
            if msg["type"] == "pong":
                break
        assert "pong" in seen_types
        assert "event" in seen_types
