@echo off
title SENTINEL - API Security & Rate Limiting System
echo ====================================================
echo   Starting SENTINEL Backend (127.0.0.1:8000)
echo   Starting SENTINEL Frontend (localhost:5173)
echo ====================================================

start "SENTINEL Backend" cmd /k "cd /d %~dp0backend && .\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"
start "SENTINEL Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo Both services launched in dedicated terminal windows.
echo Frontend: http://localhost:5173
echo Backend : http://127.0.0.1:8000
echo Swagger : http://127.0.0.1:8000/docs
echo ReDoc   : http://127.0.0.1:8000/redoc
