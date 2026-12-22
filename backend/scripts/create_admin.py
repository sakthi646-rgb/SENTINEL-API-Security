from __future__ import annotations

import argparse
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import Base, SessionLocal, engine
from app.models import User, UserRole
from app.security.password import hash_password, validate_password_strength
from app.services.seed_service import ensure_baseline_defaults


def main() -> int:
    parser = argparse.ArgumentParser(description="Create initial SENTINEL administrator user.")
    parser.add_argument("--username", default="admin")
    parser.add_argument("--email", default="admin@sentinel.example")
    parser.add_argument("--full-name", default="SENTINEL Administrator")
    parser.add_argument("--password", default="")
    args = parser.parse_args()

    password = args.password
    if not password:
        password = getpass.getpass("Enter administrator password (min 8 chars, mixed case, digit, symbol): ")
        confirm = getpass.getpass("Confirm administrator password: ")
        if password != confirm:
            print("Error: Passwords do not match.")
            return 1

    ok, err = validate_password_strength(password)
    if not ok:
        print(f"Error: {err}")
        return 1

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ensure_baseline_defaults(db)
        existing = db.query(User).filter((User.username == args.username) | (User.email == args.email)).first()
        if existing:
            print(f"Administrator or account '{existing.username}' already exists (role={existing.role.value}).")
            return 0
        admin = User(
            full_name=args.full_name,
            email=args.email.lower(),
            username=args.username,
            password_hash=hash_password(password),
            role=UserRole.ADMIN,
            is_active=True,
        )
        db.add(admin)
        db.commit()
        print(f"Created ADMIN user '{admin.username}' ({admin.email}).")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
