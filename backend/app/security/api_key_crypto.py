from __future__ import annotations

import hashlib
import hmac
import secrets
from typing import Tuple


KEY_ENV_PREFIX = "snt_live_"


def generate_api_key() -> Tuple[str, str, str]:
    """Return (raw_key, key_hash, key_prefix). Raw key must only be shown once."""
    secret_part = secrets.token_urlsafe(32)
    raw_key = f"{KEY_ENV_PREFIX}{secret_part}"
    key_prefix = raw_key[:14]
    key_hash = hash_api_key(raw_key)
    return raw_key, key_hash, key_prefix


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def verify_api_key_hash(raw_key: str, stored_hash: str) -> bool:
    computed = hash_api_key(raw_key)
    return hmac.compare_digest(computed, stored_hash)


def mask_api_key(key_prefix: str) -> str:
    prefix = (key_prefix or KEY_ENV_PREFIX)[:14]
    return f"{prefix}{'*' * 20}"
