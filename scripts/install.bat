@echo off
setlocal
cd /d "%~dp0\.."

if exist package-lock.json (
  call npm ci
) else (
  call npm install
)
call npm run build
echo Install complete. Next: copy config\config.example.yaml to config\config.yaml and start.
endlocal
