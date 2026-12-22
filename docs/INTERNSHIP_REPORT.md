# Internship Project Report — SENTINEL: API Security & Rate Limiting System

## 1. Abstract
Modern distributed web architectures expose numerous REST and WebSocket endpoints that are prime targets for credential stuffing, automated scraping, brute-force authentication, injection attacks, and quota exhaustion. **SENTINEL** is a centralized full-stack API Security & Rate Limiting Gateway paired with a Security Operations Center (SOC) web console. Built with FastAPI, SQLAlchemy 2.x, MySQL 8.x schema migrations, Prometheus, and React, it enforces layered perimeter protection while giving administrators and developers real-time visibility into API traffic and incidents.

## 2. Objectives
- Implement secure role-based JWT authentication (`ADMIN`, `DEVELOPER`, `VIEWER`) with refresh token rotation, session revocation, account lockout, and double-submit CSRF protection.
- Provision cryptographically random API keys (`snt_live_*`) stored solely as SHA-256 hashes with granular endpoint permissions and expirations.
- Combine SlowAPI limiters with persistent database rate-limit buckets featuring atomic concurrent updates and standard `X-RateLimit-*` / `Retry-After` headers.
- Provide zero-trust input inspection (SQLi, XSS, path traversal, command/header injection) alongside Fail-Closed IPv4/IPv6 CIDR access control and proxy-spoof protection.
- Deliver real-time WebSocket telemetry, alert deduplication, analytics CSV/PDF reporting, and Prometheus `/metrics` monitoring.

## 3. Architecture & Technology Stack
- **Backend:** Python 3.13, FastAPI, Uvicorn, SQLAlchemy 2.x ORM, Alembic, Pydantic v2, Passlib (bcrypt), python-jose (HS256 JWT), SlowAPI, ReportLab, prometheus-client.
- **Database:** MySQL 8.x (`api_security_db`, `utf8mb4_unicode_ci`) with 14 normalized tables, foreign keys, `back_populates` relationships, unique constraints, and performance indexes.
- **Frontend:** React 18, Vite, Tailwind CSS, Framer Motion, Recharts, Lucide React, Axios, React Router v6.
- **Monitoring & DevOps:** Prometheus, Grafana dashboard provisioning, Docker Compose, Heroku `Procfile`, and Windows `setup.ps1` / `start.bat`.

## 4. Security Design Highlights
1. **Secret Hygiene:** Passwords use Passlib bcrypt; API keys, refresh tokens, and password reset tokens are hashed via SHA-256 before persistence; sensitive request/response fields are stripped via `sanitize_dict` prior to logging.
2. **Atomic Quota Enforcement:** Persistent rate buckets use an `UPDATE ... WHERE` + nested `IntegrityError` retry pattern so concurrent bursts cannot bypass rate limits due to read-modify-write race conditions.
3. **Zero-Trust Payload Inspection:** Every inspectable API route is scanned for bounded threat signatures regardless of IP whitelist status, while trusted proxies are validated strictly against `TRUSTED_PROXIES`.

## 5. Verification & Results
- **Backend Automated Tests:** 13 / 13 passed via Pytest (`test_auth.py`, `test_api_keys.py`, `test_rate_limiting.py`, `test_ip_and_validation.py`, `test_models_and_users.py`, `test_monitoring_and_ws.py`).
- **Frontend Tests & Build:** 2 / 2 Vitest + React Testing Library tests passed; Vite production bundle succeeded cleanly.
- **Browser Integration:** Playwright Chrome verification confirmed startup health screen, API key issuance, live gateway SQLi WAF enforcement (`403`), real-time WebSocket events, PDF analytics report download, and responsive mobile rendering (see `docs/screenshots/`).
