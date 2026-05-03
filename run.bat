@echo off
title Customer Behavior Analysis Demo
echo ============================================
echo  Customer Behavior Analysis Demo
echo ============================================
echo.

cd /d "%~dp0"

echo [1/2] Starting Backend (FastAPI :8000) ...
start "Backend - FastAPI" cmd /k "cd /d %~dp0backend && .venv\Scripts\uvicorn app.main:app --reload --port 8000"

timeout /t 3 /nobreak >nul

echo [2/2] Starting Frontend (Vite :5173) ...
start "Frontend - Vite" cmd /k "cd /d %~dp0frontend && npm run dev"

timeout /t 4 /nobreak >nul

echo.
echo ============================================
echo  Demo dang chay tai: http://localhost:5173
echo  Backend API docs:   http://localhost:8000/docs
echo ============================================
echo.
echo Nhan phim bat ky de mo trinh duyet...
pause >nul

start "" "http://localhost:5173"
