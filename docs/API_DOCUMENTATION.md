# SENTINEL REST API Documentation (`/api/v1`)

Interactive OpenAPI specifications are served automatically when the backend runs:
- **Swagger UI:** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`

## Authentication Endpoints
| Method | Endpoint | Rate Limit | Auth | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | 3/min | Public | Register a new `DEVELOPER` account |
| `POST` | `/api/v1/auth/login` | 5/min | Public | Issue JWT access + rotating refresh token |
| `POST` | `/api/v1/auth/refresh` | 100/min | Refresh + CSRF | Rotate refresh token and renew access JWT |
| `POST` | `/api/v1/auth/logout` | 100/min | Refresh + CSRF | Revoke session & clear cookies |
| `POST` | `/api/v1/auth/forgot-password` | 3/min | Public | Issue single-use hashed reset token |
| `POST` | `/api/v1/auth/reset-password` | 100/min | Reset Token | Reset password & revoke active sessions |
| `GET/PATCH` | `/api/v1/auth/me` | 100/min | Bearer JWT | Fetch or update operator profile |
| `POST` | `/api/v1/auth/change-password` | 100/min | Bearer JWT | Verify current password & update hash |
| `GET/DELETE` | `/api/v1/auth/sessions` | 100/min | Bearer JWT | Inspect or revoke active sessions |

## API Key Management
| Method | Endpoint | Roles | Description |
|---|---|---|---|
| `GET` | `/api/v1/keys` | All | Paginated masked key list (scoped by role) |
| `POST` | `/api/v1/keys` | ADMIN, DEVELOPER | Issue new `snt_live_*` key (raw secret shown once) |
| `GET/PATCH/DELETE` | `/api/v1/keys/{id}` | ADMIN, Owner | Inspect, update, toggle, or permanently revoke key |
| `POST` | `/api/v1/keys/{id}/rotate` | ADMIN, Owner | Generate new key hash & revoke prior secret |
| `GET` | `/api/v1/keys/{id}/usage` | ADMIN, Owner, VIEWER | Daily usage & recent requests per key |

## Rate Limiting, Security Rules, Alerts & IP Control
- `GET/POST/PATCH/DELETE /api/v1/rate-limits` & `GET /api/v1/rate-limits/usage`
- `GET /api/v1/alerts`, `PATCH /api/v1/alerts/{id}/resolve`, `PATCH /api/v1/alerts/{id}/reopen`
- `GET/POST/PATCH/DELETE /api/v1/security-rules`
- `GET/POST/PATCH/DELETE /api/v1/whitelist` & `/api/v1/blacklist` & `GET /api/v1/ip-management/audit`

## Monitoring, Reports, Users, Settings & Demo Gateway
- `GET /api/v1/dashboard/stats`, `GET /api/v1/logs`, `GET /api/v1/logs/export`
- `GET /api/v1/analytics`, `GET /api/v1/analytics/export/csv`, `GET /api/v1/analytics/export/pdf`
- `GET /api/v1/health`, `WS /api/v1/ws/monitoring?token=<jwt>`
- `GET/POST/PATCH/DELETE /api/v1/users`, `GET /api/v1/audit-logs`, `GET/PATCH /api/v1/settings`
- **Protected Demo Gateway (`X-API-Key`):** `GET /api/v1/demo/data`, `POST /api/v1/demo/echo`, `POST /api/v1/demo/sensitive` (10 req/min)
- **Prometheus Metrics:** `GET /metrics` (requires `ADMIN` JWT or `X-Metrics-Token`)
