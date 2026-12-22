from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import and_, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import RateLimitRecord, RateLimitRule
from app.utils.time_utils import ensure_utc


@dataclass
class RateLimitDecision:
    allowed: bool
    limit: int
    remaining: int
    reset_epoch: int
    retry_after: int
    current_count: int
    window_seconds: int


def _match_endpoint_rule(db: Session, endpoint: str, method: str) -> Optional[RateLimitRule]:
    rules = db.query(RateLimitRule).filter(RateLimitRule.is_active.is_(True)).all()
    exact_match: Optional[RateLimitRule] = None
    prefix_match: Optional[RateLimitRule] = None

    for r in rules:
        if r.method not in ("ALL", method.upper()):
            continue
        if r.endpoint == endpoint:
            exact_match = r
            break
        if r.endpoint.endswith("*") and endpoint.startswith(r.endpoint[:-1]):
            if prefix_match is None or len(r.endpoint) > len(prefix_match.endpoint):
                prefix_match = r
        elif r.endpoint != "/" and endpoint.startswith(r.endpoint.rstrip("/")):
            if prefix_match is None or len(r.endpoint) > len(prefix_match.endpoint):
                prefix_match = r
    return exact_match or prefix_match


def resolve_effective_limit(
    db: Session,
    endpoint: str,
    method: str,
    api_key_limit: Optional[int] = None,
    default_limit: int = 100,
    default_window: int = 60,
) -> tuple[int, int]:
    rule = _match_endpoint_rule(db, endpoint, method)
    if rule:
        effective = min(rule.limit, api_key_limit) if api_key_limit else rule.limit
        return effective, rule.time_window
    if api_key_limit:
        return api_key_limit, default_window
    return default_limit, default_window


def increment_and_check_rate_limit(
    db: Session,
    *,
    identifier: str,
    endpoint: str,
    method: str,
    limit: int,
    window_seconds: int,
) -> RateLimitDecision:
    """Atomically increment persistent rate limit bucket with update-first concurrency safety."""
    now = datetime.now(timezone.utc)
    epoch = int(now.timestamp())
    bucket_start_ts = (epoch // window_seconds) * window_seconds
    window_start = datetime.fromtimestamp(bucket_start_ts, tz=timezone.utc)
    window_end = window_start + timedelta(seconds=window_seconds)
    reset_epoch = int(window_end.timestamp())
    retry_after = max(1, reset_epoch - epoch)
    norm_method = method.upper()

    for _ in range(3):
        upd = (
            update(RateLimitRecord)
            .where(
                and_(
                    RateLimitRecord.identifier == identifier,
                    RateLimitRecord.endpoint == endpoint,
                    RateLimitRecord.method == norm_method,
                    RateLimitRecord.window_start == window_start,
                )
            )
            .values(request_count=RateLimitRecord.request_count + 1, updated_at=now)
        )
        res = db.execute(upd)
        if res.rowcount and res.rowcount > 0:
            db.flush()
            rec = (
                db.query(RateLimitRecord)
                .filter(
                    RateLimitRecord.identifier == identifier,
                    RateLimitRecord.endpoint == endpoint,
                    RateLimitRecord.method == norm_method,
                    RateLimitRecord.window_start == window_start,
                )
                .one()
            )
            count = rec.request_count
            allowed = count <= limit
            remaining = max(0, limit - count)
            return RateLimitDecision(
                allowed=allowed,
                limit=limit,
                remaining=remaining,
                reset_epoch=reset_epoch,
                retry_after=0 if allowed else retry_after,
                current_count=count,
                window_seconds=window_seconds,
            )

        rec = RateLimitRecord(
            identifier=identifier,
            endpoint=endpoint,
            method=norm_method,
            request_count=1,
            window_start=window_start,
            window_end=window_end,
        )
        try:
            with db.begin_nested():
                db.add(rec)
                db.flush()
            return RateLimitDecision(
                allowed=1 <= limit,
                limit=limit,
                remaining=max(0, limit - 1),
                reset_epoch=reset_epoch,
                retry_after=0 if 1 <= limit else retry_after,
                current_count=1,
                window_seconds=window_seconds,
            )
        except IntegrityError:
            # Concurrent insert raced on the unique bucket key; retry atomic UPDATE.
            continue

    # Defensive fallback if high contention exhausted retries
    return RateLimitDecision(
        allowed=False,
        limit=limit,
        remaining=0,
        reset_epoch=reset_epoch,
        retry_after=retry_after,
        current_count=limit + 1,
        window_seconds=window_seconds,
    )


def cleanup_expired_buckets(db: Session) -> int:
    now = datetime.now(timezone.utc)
    deleted = db.query(RateLimitRecord).filter(RateLimitRecord.window_end < now - timedelta(hours=2)).delete()
    db.flush()
    return int(deleted)
