@echo off
setlocal
cd /d "%~dp0\.."

if "%MYSQLDBMCP_CONFIG%"=="" set MYSQLDBMCP_CONFIG=%cd%\config\config.yaml
if not exist "%MYSQLDBMCP_CONFIG%" (
  echo Missing %MYSQLDBMCP_CONFIG% — copying from config.example.yaml
  if not exist config mkdir config
  copy /Y config\config.example.yaml "%MYSQLDBMCP_CONFIG%" >nul
)

if not exist dist\index.js call npm run build
node dist\index.js --mode stdio --config "%MYSQLDBMCP_CONFIG%"
endlocal
