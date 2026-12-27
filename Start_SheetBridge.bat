@echo off
title SheetBridge - Excel to CRM Importer
echo Starting SheetBridge (FastAPI + React + SQLite)...
cd /d "%~dp0sheetbridge-app\backend"

if not exist "..\frontend\dist\index.html" (
    echo Frontend build not found. Building React app...
    cd /d "%~dp0sheetbridge-app\frontend"
    call npm.cmd install
    call npm.cmd run build
    cd /d "%~dp0sheetbridge-app\backend"
)

python -c "import fastapi, uvicorn, pydantic" >nul 2>&1
if errorlevel 1 (
    echo Installing Python dependencies...
    python -m pip install -r requirements.txt
)

echo.
echo Starting server at http://127.0.0.1:8000 ...
echo The browser will open automatically once the server is ready.
echo Press Ctrl+C to stop the server.
echo.

start "" /b powershell -NoProfile -Command "for ($i=0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/api/health' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { Start-Process 'http://127.0.0.1:8000'; break } } catch {}; Start-Sleep -Milliseconds 300 }"

python -m uvicorn main:app --host 127.0.0.1 --port 8000
pause
