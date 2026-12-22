# SENTINEL Prometheus & Grafana Monitoring Guide

1. Set `METRICS_API_TOKEN` in `backend/.env` to a high-entropy token.
2. Start the full stack via `docker compose up -d` (includes MySQL 8, FastAPI backend, React frontend, Prometheus, and Grafana).
3. Access Prometheus at http://localhost:9090 and Grafana at http://localhost:3000 (`admin` / configure password via environment).
4. The `/metrics` endpoint exposes low-cardinality operational metrics only (`method`, `route_group`, `status_class`, `reason`, `scope`, `severity`), preventing high-cardinality label explosion and leaking sensitive identifiers.
