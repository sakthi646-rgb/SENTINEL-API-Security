from __future__ import annotations


def test_api_key_lifecycle_masking_rotation_permissions_and_rbac(
    client, dev_headers, dev_other_headers, viewer_headers, admin_headers
):
    # Viewer cannot create keys
    v_create = client.post(
        "/api/v1/keys",
        headers=viewer_headers,
        json={"name": "Viewer Key", "permissions": ["demo:read"], "rate_limit": 50},
    )
    assert v_create.status_code == 403

    # Developer creates API key -> raw_key returned only once
    create_res = client.post(
        "/api/v1/keys",
        headers=dev_headers,
        json={"name": "Checkout Service", "permissions": ["demo:read"], "rate_limit": 50, "expires_in_days": 30},
    )
    assert create_res.status_code == 201
    created = create_res.json()
    raw_key = created["raw_key"]
    key_id = created["id"]
    assert raw_key.startswith("snt_live_")
    assert "*" in created["masked_key"]

    # Listing does NOT return raw_key
    list_res = client.get("/api/v1/keys", headers=dev_headers)
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1
    assert "raw_key" not in list_res.json()["items"][0]

    # Another developer cannot access/modify/delete dev's key
    other_get = client.get(f"/api/v1/keys/{key_id}", headers=dev_other_headers)
    assert other_get.status_code == 403

    # Admin CAN inspect usage
    usage_res = client.get(f"/api/v1/keys/{key_id}/usage", headers=admin_headers)
    assert usage_res.status_code == 200

    # Test gateway endpoint: demo:read allowed, demo:write rejected for read-only key
    ok_demo = client.get("/api/v1/demo/data", headers={"X-API-Key": raw_key})
    assert ok_demo.status_code == 200
    forbidden_demo = client.post(
        "/api/v1/demo/echo",
        headers={"X-API-Key": raw_key},
        json={"message": "hello sentinel"},
    )
    assert forbidden_demo.status_code == 403

    # Rotate key -> old raw_key invalidated immediately
    rot = client.post(f"/api/v1/keys/{key_id}/rotate", headers=dev_headers)
    assert rot.status_code == 200
    new_raw = rot.json()["raw_key"]
    assert new_raw != raw_key

    assert client.get("/api/v1/demo/data", headers={"X-API-Key": raw_key}).status_code == 401
    assert client.get("/api/v1/demo/data", headers={"X-API-Key": new_raw}).status_code == 200

    # Deactivate key
    patch = client.patch(f"/api/v1/keys/{key_id}", headers=dev_headers, json={"is_active": False})
    assert patch.status_code == 200
    assert client.get("/api/v1/demo/data", headers={"X-API-Key": new_raw}).status_code == 403

    # Revoke / delete
    delete_res = client.delete(f"/api/v1/keys/{key_id}", headers=dev_headers)
    assert delete_res.status_code == 200
    assert client.get(f"/api/v1/keys/{key_id}", headers=dev_headers).status_code == 404
