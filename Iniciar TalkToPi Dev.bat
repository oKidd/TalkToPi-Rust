@echo off
setlocal
cd /d "%~dp0"

title TalkToPi - Desarrollo

if not exist "node_modules" (
  echo No se encontraron las dependencias de Node.js.
  echo Ejecuta npm install en esta carpeta y vuelve a intentarlo.
  pause
  exit /b 1
)

call npm run electron:dev
if errorlevel 1 (
  echo.
  echo TalkToPi no pudo iniciarse. Revisa el mensaje de error anterior.
  pause
)
endlocal
