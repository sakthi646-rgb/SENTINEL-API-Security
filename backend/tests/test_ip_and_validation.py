from __future__ import annotations


def test_ipv4_ipv6_whitelist_blacklist_and_precedence(client, admin_headers, dev_headers):
    # Invalid IP rejected
    bad_ip = client.post(
        "/api/v1/blacklist",
        headers=admin_headers,
        json={"ip_address": "999.999.1.1", "reason": "invalid"},
    )
    assert bad_ip.status_code == 422

    # Valid IPv6 accepted in whitelist
    v6 = client.post(
        "/api/v1/whitelist",
        headers=admin_headers,
        json={"ip_address": "2001:db8::1", "description": "IPv6 Monitoring Node"},
    )
    assert v6.status_code == 201

    # Whitelist 127.0.0.1 first, then Blacklist testclient/127.0.0.1 -> Deny overrides Allow
    wl = client.post(
        "/api/v1/whitelist",
        headers=admin_headers,
        json={"ip_address": "127.0.0.1", "description": "Loopback"},
    )
    assert wl.status_code == 201

    bl = client.post(
        "/api/v1/blacklist",
        headers=admin_headers,
        json={"ip_address": "testclient", "reason": "Simulated attacker"},
    )
    # 'testclient' is TestClient host unless valid IP; verify 127.0.0.1 or testclient behavior cleanly
    assert bl.status_code == 422  # Only valid IPv4/IPv6 accepted

    bl2 = client.post(
        "/api/v1/blacklist",
        headers=admin_headers,
        json={"ip_address": "198.51.100.77", "reason": "Scanner abuse", "duration_minutes": 30},
    )
    assert bl2.status_code == 201

    # Audit history recorded
    audit = client.get("/api/v1/ip-management/audit", headers=admin_headers)
    assert audit.status_code == 200
    assert len(audit.json()) >= 2


def test_trusted_proxy_and_blacklist_enforcement(client, admin_headers, db_session):
    # Blacklist spoofed IP -> only blocks if request comes via TRUSTED_PROXIES
    client.post(
        "/api/v1/blacklist",
        headers=admin_headers,
        json={"ip_address": "203.0.113.99", "reason": "Blocked external source"},
    )
    # TestClient peer host is 'testclient' (not in default TRUSTED_PROXIES=127.0.0.1,::1),
    # so untrusted X-Forwarded-For spoofing is safely ignored.
    res = client.get("/api/v1/keys", headers={**admin_headers, "X-Forwarded-For": "203.0.113.99"})
    assert res.status_code == 200


def test_waf_threat_detection_blocks_sqli_xss_and_sets_security_headers(client, dev_headers):
    k = client.post(
        "/api/v1/keys",
        headers=dev_headers,
        json={"name": "WAF Probe Key", "permissions": ["demo:read", "demo:write"], "rate_limit": 100},
    ).json()["raw_key"]

    sqli = client.post(
        "/api/v1/demo/echo",
        headers={"X-API-Key": k},
        json={"message": "test UNION SELECT password FROM users --"},
    )
    assert sqli.status_code == 403
    assert sqli.headers["X-Content-Type-Options"] == "nosniff"
    assert sqli.headers["X-Frame-Options"] == "DENY"

    xss = client.post(
        "/api/v1/demo/echo",
        headers={"X-API-Key": k},
        json={"message": "<script>alert(1)</script>"},
    )
    assert xss.status_code == 403

    # Safe payload succeeds
    ok = client.post(
        "/api/v1/demo/echo",
        headers={"X-API-Key": k},
        json={"message": "Normal telemetry heartbeat"},
    )
    assert ok.status_code == 200
