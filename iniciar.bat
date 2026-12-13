@echo off
title NoteCode - servidor
cd /d "%~dp0"

where py >nul 2>nul && (set PY=py) || (set PY=python)
%PY% --version >nul 2>nul || (
  echo [ERROR] No se encontro Python. Instalalo desde https://www.python.org/downloads/
  echo         y marca "Add python.exe to PATH" durante la instalacion.
  pause
  exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
  echo Creando entorno virtual...
  %PY% -m venv .venv || (echo [ERROR] No se pudo crear el entorno virtual & pause & exit /b 1)
)

echo Instalando dependencias...
".venv\Scripts\python.exe" -m pip install -q -r requirements.txt || (echo [ERROR] Fallo pip install & pause & exit /b 1)

echo.
echo ==============================================
echo  NoteCode corriendo en http://127.0.0.1:8000
echo  NO cierres esta ventana mientras lo uses.
echo  Para detenerlo: Ctrl + C
echo ==============================================
echo.
rem Abre el navegador recien cuando el servidor responde (espera hasta ~15 s)
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 30;$i++){try{Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000 -TimeoutSec 1 | Out-Null; Start-Process http://127.0.0.1:8000; break}catch{Start-Sleep -Milliseconds 500}}"
".venv\Scripts\python.exe" -m uvicorn server.main:app --reload --host 127.0.0.1 --port 8000
pause
