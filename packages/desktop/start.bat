@echo off
cd /d "%~dp0"

echo [1/3] Building main process...
call node build-main.cjs
if %errorlevel% neq 0 (
    echo BUILD FAILED
    pause
    exit /b 1
)

echo [2/3] Starting dev server + Electron...
start "Vite" /min cmd /c "npx vite --config vite.config.ts --port 5173 --strictPort"
timeout /t 3 /nobreak >nul

echo [3/3] Launching app...
set NODE_ENV=development
start "" /min cmd /c "npx electron ..\..\electron-dist"

echo Done! Look for the window on your taskbar.
pause
