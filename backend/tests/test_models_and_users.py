from __future__ import annotations

from app.models import APIKey, UserRole


def test_admin_user_crud_and_orm_relationships(client, admin_headers, db_session):
    # Create DEVELOPER user via admin endpoint
    c_res = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={
            "full_name": "Ops Analyst",
            "username": "ops_analyst",
            "email": "ops@sentinel-test.example",
            "password": "OpsStrongPass@2026!",
            "role": UserRole.VIEWER.value,
        },
    )
    assert c_res.status_code == 201
    uid = c_res.json()["id"]

    # Update role & deactivate
    u_res = client.patch(
        f"/api/v1/users/{uid}",
        headers=admin_headers,
        json={"role": UserRole.DEVELOPER.value, "is_active": False},
    )
    assert u_res.status_code == 200
    assert u_res.json()["role"] == UserRole.DEVELOPER.value
    assert u_res.json()["is_active"] is False

    # Audit logs record user creation & updates
    aud = client.get("/api/v1/audit-logs", headers=admin_headers)
    assert aud.status_code == 200
    actions = [a["action"] for a in aud.json()]
    assert "ADMIN_USER_CREATED" in actions
    assert "ADMIN_USER_UPDATED" in actions

    # Verify APIKey relationship back_populates cleanly
    from app.models import User

    user_obj = db_session.query(User).filter(User.id == uid).first()
    key = APIKey(
        key_hash="sha256_dummy_relationship_test_hash_0123456789",
        key_prefix="snt_live_rel",
        name="Rel Key",
        user_id=user_obj.id,
        permissions=["demo:read"],
        rate_limit=50,
    )
    db_session.add(key)
    db_session.commit()
    db_session.refresh(user_obj)
    assert len(user_obj.api_keys) == 1
    assert user_obj.api_keys[0].user.username == "ops_analyst"

    # Delete user cascades keys cleanly
    d_res = client.delete(f"/api/v1/users/{uid}", headers=admin_headers)
    assert d_res.status_code == 200
    assert db_session.query(APIKey).filter(APIKey.user_id == uid).count() == 0
