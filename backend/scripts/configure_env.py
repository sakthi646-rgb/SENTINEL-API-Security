from __future__ import annotations

import getpass
import secrets
from pathlib import Path


def main() -> int:
    backend_dir = Path(__file__).resolve().parent.parent
    env_path = backend_dir / ".env"

    if env_path.exists():
        print(f"Notice: {env_path} already exists and will not be overwritten automatically.")
        return 0

    print("=== SENTINEL Interactive Environment Configuration ===")
    db_host = input("MySQL Host [localhost]: ").strip() or "localhost"
    db_port = input("MySQL Port [3306]: ").strip() or "3306"
    db_name = input("MySQL Database Name [api_security_db]: ").strip() or "api_security_db"
    db_user = input("MySQL User [security_user]: ").strip() or "security_user"
    db_pass = getpass.getpass("MySQL User Password (leave empty for local dev SQLite fallback): ")

    jwt_secret = secrets.token_urlsafe(48)
    metrics_token = secrets.token_urlsafe(24)

    lines = [
        f"DB_HOST={db_host}",
        f"DB_PORT={db_port}",
        f"DB_NAME={db_name}",
        f"DB_USER={db_user}",
        f"DB_PASSWORD={db_pass}",
        f"JWT_SECRET_KEY={jwt_secret}",
        "JWT_ALGORITHM=HS256",
        "ACCESS_TOKEN_EXPIRE_MINUTES=15",
        "REFRESH_TOKEN_EXPIRE_DAYS=7",
        "FRONTEND_URL=http://localhost:5173",
        "BACKEND_URL=http://127.0.0.1:8000",
        "DEBUG=False",
        "TRUSTED_PROXIES=127.0.0.1,::1",
        f"METRICS_API_TOKEN={metrics_token}",
        "COOKIE_SECURE=False",
        "LOG_LEVEL=INFO",
    ]
    env_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Generated secure configuration at {env_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
