from __future__ import annotations

from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import QueuePool

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def build_engine(url: str | URL | None = None):
    settings = get_settings()
    target_url: URL = (
        url if isinstance(url, URL)
        else make_url(url) if isinstance(url, str)
        else settings.sqlalchemy_url
    )

    if target_url.get_backend_name() == "sqlite":
        engine = create_engine(
            target_url,
            connect_args={"check_same_thread": False, "timeout": 15.0},
            pool_pre_ping=True,
            future=True,
        )

        @event.listens_for(engine, "connect")
        def _sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA busy_timeout=15000")
            cursor.close()

        return engine

    return create_engine(
        target_url,
        poolclass=QueuePool,
        pool_size=10,
        max_overflow=20,
        pool_recycle=1800,
        pool_pre_ping=True,
        echo=settings.DEBUG,
        future=True,
    )


engine = build_engine()
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
