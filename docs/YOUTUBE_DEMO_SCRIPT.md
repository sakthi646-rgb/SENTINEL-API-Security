# Four-Minute YouTube Demonstration Script — SENTINEL

**[0:00 – 0:30] Introduction & Startup Animation**
- Show the **SENTINEL** 3–5 second crimson particle-to-shield startup reveal. Point out live verification calling `GET /api/v1/health` (`"Security System Initialized"`) and `Skip Intro`.
- Highlight deep black (`#050608`) & crimson (`#FF223D`) SOC design language.

**[0:30 – 1:15] Authentication, RBAC & Account Security**
- Demonstrate Operator Registration with interactive 5-point password strength validation (noting roles stay locked to `DEVELOPER`).
- Log in to the Dashboard, navigate to **Profile & Sessions**, and show live JWT session tracking and one-click session revocation.

**[1:15 – 2:10] API Keys & Live Gateway Protection (WAF + Rate Limiting)**
- Open **API Keys**, create a scoped key (`demo:read`, `demo:write`, `5 req/min`), and show the SHA-256 hashed one-time secret reveal modal + masked table display.
- Navigate to **API Documentation -> Live Gateway Probe**:
  1. Call `GET /api/v1/demo/data` using `X-API-Key` -> `200 OK` with `X-RateLimit-*` headers.
  2. Trigger `"Load SQLi Test Payload"` (`UNION SELECT`) -> instant `403 Forbidden` blocked by SENTINEL's inspection shield.
  3. Trigger rapid bursts past the quota -> `429 Too Many Requests` with `Retry-After` header.

**[2:10 – 3:10] Real-Time WebSocket Stream, Alerts & IP Access Control**
- Switch to **Live Monitoring** (`WS /api/v1/ws/monitoring`) to show those exact `200`, `403`, and `429` requests streaming live with Pause/Resume and sanitized detail inspection.
- Open **Security Alerts** to resolve the generated SQLi / Rate Limit alert, then open **IP Management** to show IPv4/IPv6 validation, Deny-Overrides-Allow precedence, and audit logs.

**[3:10 – 4:00] Analytics Reports, Prometheus & Closing**
- Open **Dashboard** and **Analytics** to switch `5m` / `24h` / `30d` filters and download the real **ReportLab PDF Security Report** and CSV export.
- Mention automated Pytest + Vitest coverage and Swagger UI (`/docs`) + Prometheus `/metrics`, concluding with SENTINEL's motto: **Secure. Monitor. Protect.**
