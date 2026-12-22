from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

os.environ["DATABASE_URL_OVERRIDE"] = "sqlite:///./_pytest_sentinel.db"
os.environ["JWT_SECRET_KEY"] = "pytest-super-secret-jwt-key-for-sentinel-2026-verify"
os.environ["DEBUG"] = "True"
os.environ["METRICS_API_TOKEN"] = "pytest-metrics-token"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

import app.database as db_mod
import app.middleware.security_middleware as mw_mod
import app.routers.monitoring as mon_mod
from app.database import Base, get_db
from app.main import create_app
from app.middleware.rate_limit_middleware import limiter
from app.models import User, UserRole
from app.security.jwt_handler import create_access_token
from app.security.password import hash_password
from app.services.seed_service import ensure_baseline_defaults

TEST_DB_PATH = Path(__file__).resolve().parent.parent / "_pytest_sentinel.db"
TEST_ENGINE = create_engine(
    f"sqlite:///{TEST_DB_PATH}",
    connect_args={"check_same_thread": False, "timeout": 15.0},
    future=True,
)


@event.listens_for(TEST_ENGINE, "connect")
def _fk_pragma(dbapi_conn, _):
    cur = dbapi_conn.cursor()
    cur.execute("PRAGMA foreign_keys=ON")
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA busy_timeout=15000")
    cur.close()


TestingSessionLocal = sessionmaker(bind=TEST_ENGINE, autocommit=False, autoflush=False, expire_on_commit=False)

# Patch module-level SessionLocal/engine cleanly for isolated testing
db_mod.engine = TEST_ENGINE
db_mod.SessionLocal = TestingSessionLocal
mw_mod.SessionLocal = TestingSessionLocal
mon_mod.SessionLocal = TestingSessionLocal


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=TEST_ENGINE)
    Base.metadata.create_all(bind=TEST_ENGINE)
    limiter.reset()
    db = TestingSessionLocal()
    try:
        ensure_baseline_defaults(db)
    finally:
        db.close()
    yield
    Base.metadata.drop_all(bind=TEST_ENGINE)


@pytest.fixture()
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client():
    app = create_app()

    def _override_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_db
    with TestClient(app) as c:
        yield c


def _make_user(db, username: str, role: UserRole) -> User:
    u = User(
        full_name=f"{username} Full",
        email=f"{username}@sentinel-test.example",
        username=username,
        password_hash=hash_password("StrongPass@2026!"),
        role=role,
        is_active=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


@pytest.fixture()
def admin_user(db_session):
    return _make_user(db_session, "admin_test", UserRole.ADMIN)


@pytest.fixture()
def dev_user(db_session):
    return _make_user(db_session, "dev_test", UserRole.DEVELOPER)


@pytest.fixture()
def dev_other_user(db_session):
    return _make_user(db_session, "dev_other", UserRole.DEVELOPER)


@pytest.fixture()
def viewer_user(db_session):
    return _make_user(db_session, "viewer_test", UserRole.VIEWER)


@pytest.fixture()
def admin_headers(admin_user):
    tok = create_access_token(admin_user.id, admin_user.username, admin_user.role.value)
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture()
def dev_headers(dev_user):
    tok = create_access_token(dev_user.id, dev_user.username, dev_user.role.value)
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture()
def dev_other_headers(dev_other_user):
    tok = create_access_token(dev_other_user.id, dev_other_user.username, dev_other_user.role.value)
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture()
def viewer_headers(viewer_user):
    tok = create_access_token(viewer_user.id, viewer_user.username, viewer_user.role.value)
    return {"Authorization": f"Bearer {tok}"}
