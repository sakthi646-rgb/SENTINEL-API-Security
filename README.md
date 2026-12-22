# SENTINEL — API Security & Rate Limiting System

**Tagline:** *Secure. Monitor. Protect.*

SENTINEL is an enterprise-grade centralized API security, identity gateway, atomic rate-limiting, IP access control, threat inspection, and real-time telemetry monitoring platform built with **FastAPI**, **SQLAlchemy 2.x**, **MySQL 8.x**, **Prometheus**, and **React + Tailwind CSS + Recharts**.

---

## Key Capabilities

- **Cinematic SOC Interface**: Deep matte-black (`#050608`) & crimson (`#FF223D` / `#DC143C`) security operations center dashboard, animated SVG digital shield, particle mesh backdrop, responsive navigation, toast alerts, confirmation dialogs, and reduced-motion support.
- **Session Intro & Health Gate**: 3–5s particle-to-shield startup reveal displaying `"Security System Initialized"` upon live `/api/v1/health` verification (once per browser session, with Skip Intro).
- **Authentication & RBAC**: JWT access tokens (15m) + refresh token rotation with reuse detection & session revocation, Passlib bcrypt password hashing, account lockout after failed attempts, password reset single-use tokens, double-submit CSRF validation on cookie-authenticated refresh/logout, and strict `ADMIN` / `DEVELOPER` / `VIEWER` role isolation.
- **API Key Lifecycle**: Cryptographically random `snt_live_*` keys hashed via SHA-256 (`secrets.token_urlsafe`), displayed raw **once** on generation/rotation, masked everywhere else, scoped permissions, expiration dates, activate/deactivate, rotate, revoke, and individual usage analytics.
- **Hybrid Rate Limiting**: SlowAPI edge limiters paired with atomic persistent `rate_limit_records` counters in MySQL/SQLite returning `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` on HTTP `429`.
- **Defensive Request Shield & IP Access Control**: Pydantic payload validation, bounded SQLi/XSS/Path Traversal/Command Injection/Header Injection inspection (Block/Alert/Log modes), sanitized logging (zero secrets in DB logs), strict CORS & security headers, and Fail-Closed (Blacklist-overrides-Whitelist) IPv4/IPv6 CIDR filtering respecting explicitly trusted proxies only.
- **Live Monitoring & Observability**: Authenticated WebSocket telemetry stream (`/api/v1/ws/monitoring`), duplicate-suppressed security alerts, interactive analytics with CSV & ReportLab PDF export, and protected Prometheus `/metrics` with Grafana provisioning.

---

## System Architecture Diagram

```mermaid
flowchart LR
    Client["Client Apps / React SOC UI"] -->|"HTTPS / WSS / X-API-Key"| CORS["CORS & Security Headers"]
    CORS --> MW["SentinelSecurityMiddleware\n(Size Limit, Content-Type, IP Check, WAF, Rate Limit)"]
    MW --> FastAPI["FastAPI Routers (/api/v1)\nAuth · Keys · Limits · IP · Rules · Demo"]
    FastAPI --> DB[("MySQL 8.x\napi_security_db")]
    MW --> WS["Authenticated WebSocket Hub\n/api/v1/ws/monitoring"]
    MW --> Prom["Prometheus /metrics\n(Low-Cardinality Labels)"]
    Prom --> Grafana["Grafana Security Overview"]
```

---

## Database ER Summary

See [ER_DIAGRAM.md](docs/ER_DIAGRAM.md) for the complete Mermaid ERD covering all 14 tables (`users`, `api_keys`, `rate_limit_rules`, `rate_limit_records`, `ip_whitelist`, `ip_blacklist`, `request_logs`, `security_alerts`, `security_rules`, `api_usage_stats`, `refresh_tokens`, `password_reset_tokens`, `audit_logs`, `system_settings`).

---

## Local Installation (Windows)

### 1. MySQL 8.x Setup
Edit the placeholder password in `database/setup.sql`, then execute it using your MySQL administrator account:
```sql
SOURCE database/setup.sql;
```

### 2. Automated Environment Setup
Run the interactive PowerShell installer:
```powershell
.\setup.ps1
```
*(Configures Python venv, installs backend & frontend packages, and prompts securely for `.env` credentials without hardcoding secrets.)*

### 3. Database Migrations & Initial Admin
```powershell
cd backend
.\venv\Scripts\python.exe -m alembic upgrade head
.\venv\Scripts\python.exe scripts\create_admin.py
```
*(Optional presentation demo dataset — isolated & labeled `[DEMO]`)*:
```powershell
.\venv\Scripts\python.exe scripts\generate_demo_data.py
```

### 4. Start Development Stack
Double-click `start.bat` or run:
- Backend: `cd backend && .\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000`
- Frontend: `cd frontend && npm run dev`

**URLs:**
- Frontend: http://localhost:5173
- Backend API: http://127.0.0.1:8000/api/v1
- Swagger UI: http://127.0.0.1:8000/docs
- ReDoc: http://127.0.0.1:8000/redoc

---

## Testing

- **Backend (Pytest on isolated test DB)**:
  ```powershell
  cd backend
  .\venv\Scripts\python.exe -m pytest tests -v
  ```
- **Frontend (Vitest + React Testing Library)**:
  ```powershell
  cd frontend
  npm test
  ```

---

## Documentation Deliverables

- [API Documentation](docs/API_DOCUMENTATION.md)
- [Database ER Diagram](docs/ER_DIAGRAM.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Internship Project Report](docs/INTERNSHIP_REPORT.md)
- [Test Execution Report](docs/TEST_REPORT.md)
- [4-Minute YouTube Demo Script](docs/YOUTUBE_DEMO_SCRIPT.md)

## Troubleshooting & Future Enhancements

- **Missing MySQL Password**: Set `DB_PASSWORD` in `backend/.env` after running `database/setup.sql`. Without `DB_PASSWORD`, local development uses a non-production SQLite file fallback.
- **Future Enhancements**: Redis distributed rate-limit cache layer, Slack/Webhook alert forwarding, GeoIP enrichment, and WebAuthn/TOTP multi-factor operator login.
