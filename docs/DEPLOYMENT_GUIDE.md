# SENTINEL Deployment Guide (Docker, AWS, Heroku, PythonAnywhere)

## 1. Pre-Deployment Security Checklist
- Set `DEBUG=False` and `COOKIE_SECURE=True` over HTTPS.
- Generate high-entropy `JWT_SECRET_KEY` (at least 48 random URL-safe bytes) and `METRICS_API_TOKEN`.
- Restrict `FRONTEND_URL` to your exact HTTPS origin and set `TRUSTED_PROXIES` to your reverse proxy / load balancer IPs.
- Apply `database/setup.sql` using least-privilege MySQL grants.

## 2. Docker Compose (Full Stack + Prometheus + Grafana)
```bash
cp backend/.env.example backend/.env
# Populate DB_PASSWORD, JWT_SECRET_KEY, METRICS_API_TOKEN, FRONTEND_URL
docker compose up -d --build
```

## 3. AWS Deployment Architecture (EC2 / ECS + RDS MySQL 8.0)
1. Provision Amazon RDS MySQL 8.0 with utf8mb4 parameter group and private VPC security group.
2. Run `backend/scripts/configure_env.py` or inject AWS Secrets Manager env vars into ECS/EC2.
3. Run `alembic upgrade head` once from deployment job, launch Uvicorn behind Nginx/ALB (`TRUSTED_PROXIES` set to VPC ALB subnet/IP).
4. Serve built `frontend/dist` via S3 + CloudFront or Nginx reverse proxy (`/api` & `/metrics` proxied to Uvicorn).

## 4. Heroku-Compatible Deployment
- Included `Procfile` (`web: cd backend && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`).
- Provision JawsDB/ClearDB MySQL add-on or external MySQL 8 host and configure Config Vars matching `.env.example`.

## 5. PythonAnywhere ASGI Notes
- ASGI support is required for FastAPI/WebSockets (`uvicorn`/`asgi` server deployment on accounts supporting ASGI web apps); alternatively host FastAPI workers on an ASGI-capable container/VPS.
