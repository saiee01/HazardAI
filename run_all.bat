@echo off
echo ======================================================================
echo Starting AI-Powered Multi-Hazard Prediction System
echo ======================================================================
echo 1. Launching FastAPI Backend on http://127.0.0.1:8000 ...
start "Hazard AI - FastAPI Backend" cmd /k "python -m uvicorn backend.main:app --reload --port 8000"

echo 2. Launching React + Vite Frontend on http://127.0.0.1:5173 ...
start "Hazard AI - Frontend Dashboard" cmd /k "cd frontend && npm run dev -- --host 127.0.0.1 --port 5173"

echo ======================================================================
echo Both servers have been launched in separate terminal windows.
echo Dashboard URL : http://127.0.0.1:5173
echo API Docs URL  : http://127.0.0.1:8000/docs
echo ======================================================================
pause

