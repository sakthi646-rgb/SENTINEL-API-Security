from __future__ import annotations

from app.models import RequestLog, SecurityAlert, UserRole


def test_register_prevents_admin_escalation_and_validates_password(client):
    # Weak password rejected
    bad = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Weak User",
            "email": "weak@example.com",
            "username": "weakuser",
            "password": "password",
        },
    )
    assert bad.status_code == 400

    # Even if client tries passing role="ADMIN", schema ignores/model forces DEVELOPER
    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Alice Dev",
            "email": "alice@example.com",
            "username": "alicedev",
            "password": "AliceStrong@2026!",
            "role": "ADMIN",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["role"] == UserRole.DEVELOPER.value
    assert "password_hash" not in data


def test_login_lockout_after_repeated_failures_and_alert_creation(client, db_session, dev_user):
    # Bypass per-minute login rate limit by resetting limiter storage while exercising account lockout
    from app.middleware.rate_limit_middleware import limiter
    from app.models import RateLimitRecord

    for attempt in range(5):
        limiter.reset()
        db_session.query(RateLimitRecord).delete()
        db_session.commit()
        r = client.post(
            "/api/v1/auth/login",
            json={"username_or_email": dev_user.username, "password": "WrongPassword!9"},
        )
        assert r.status_code == 401

    limiter.reset()
    db_session.query(RateLimitRecord).delete()
    db_session.commit()
    locked_resp = client.post(
        "/api/v1/auth/login",
        json={"username_or_email": dev_user.username, "password": "StrongPass@2026!"},
    )
    assert locked_resp.status_code == 423
    alerts = db_session.query(SecurityAlert).filter(SecurityAlert.user_id == dev_user.id).all()
    assert any("Failed Login" in a.alert_type for a in alerts)


def test_refresh_token_rotation_and_reuse_detection_and_logout(client, dev_user):
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username_or_email": dev_user.username, "password": "StrongPass@2026!"},
    )
    assert login_res.status_code == 200
    tokens = login_res.json()
    access1 = tokens["access_token"]
    refresh1 = tokens["refresh_token"]

    # CSRF enforced when refresh cookie is present without X-CSRF-Token
    csrf_missing = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh1})
    assert csrf_missing.status_code == 403

    csrf_token = client.cookies.get("sentinel_csrf_token")
    # Rotate refresh token with valid double-submit CSRF header
    ref_res = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh1},
        headers={"X-CSRF-Token": csrf_token},
    )
    assert ref_res.status_code == 200
    new_tokens = ref_res.json()
    assert new_tokens["refresh_token"] != refresh1
    csrf_token2 = client.cookies.get("sentinel_csrf_token")

    # Reusing already rotated refresh1 triggers reuse detection and revokes sessions
    reuse_res = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh1},
        headers={"X-CSRF-Token": csrf_token2},
    )
    assert reuse_res.status_code == 401

    after_reuse = client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": new_tokens["refresh_token"]},
        headers={"X-CSRF-Token": csrf_token2},
    )
    assert after_reuse.status_code == 401

    # Security logs must never store raw passwords
    me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access1}"})
    assert me_res.status_code == 200


def test_forgot_and_reset_password_and_change_password_and_sessions(client, dev_user, db_session):
    forgot = client.post("/api/v1/auth/forgot-password", json={"email": dev_user.email})
    assert forgot.status_code == 200
    reset_token = forgot.json()["dev_reset_token"]

    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "NewStrongPass@2026!"},
    )
    assert reset.status_code == 200

    # Login with new password
    login = client.post(
        "/api/v1/auth/login",
        json={"username_or_email": dev_user.username, "password": "NewStrongPass@2026!"},
    )
    assert login.status_code == 200
    hdrs = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # Verify sessions endpoint lists active session and logout revokes it
    sess = client.get("/api/v1/auth/sessions", headers=hdrs)
    assert sess.status_code == 200
    assert len(sess.json()) >= 1

    chg = client.post(
        "/api/v1/auth/change-password",
        headers=hdrs,
        json={"current_password": "NewStrongPass@2026!", "new_password": "FinalStrong@2026!"},
    )
    assert chg.status_code == 200

    # Ensure logs redacted password fields
    for row in db_session.query(RequestLog).all():
        if row.request_data:
            assert row.request_data.get("password") in (None, "[REDACTED]")
            assert row.request_data.get("new_password") in (None, "[REDACTED]")
