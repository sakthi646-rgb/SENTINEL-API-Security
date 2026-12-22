# Interactive setup script for SENTINEL — API Security & Rate Limiting System
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Configuring SENTINEL workspace at $Root" -ForegroundColor Cyan

# 1. Backend Python virtual environment
$BackendDir = Join-Path $Root "backend"
Set-Location $BackendDir
if (-not (Test-Path ".\venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment..." -ForegroundColor Yellow
    python -m venv venv
}
Write-Host "Installing backend dependencies..." -ForegroundColor Yellow
.\venv\Scripts\python.exe -m pip install -r requirements.txt

# 2. Interactive secret configuration
.\venv\Scripts\python.exe scripts\configure_env.py

# 3. Frontend dependencies
$FrontendDir = Join-Path $Root "frontend"
Set-Location $FrontendDir
if (-not (Test-Path ".\.env")) {
    Copy-Item ".\.env.example" ".\.env"
}
Write-Host "Installing frontend Node dependencies..." -ForegroundColor Yellow
npm install

Write-Host "`nNext steps:" -ForegroundColor Green
Write-Host "1. Execute database\setup.sql in MySQL 8.x (if using MySQL)."
Write-Host "2. Run migrations: cd backend && .\venv\Scripts\python.exe -m alembic upgrade head"
Write-Host "3. Create initial admin: cd backend && .\venv\Scripts\python.exe scripts\create_admin.py"
Write-Host "4. Optional presentation demo seed: .\venv\Scripts\python.exe scripts\generate_demo_data.py"
Write-Host "5. Launch app: .\start.bat"
