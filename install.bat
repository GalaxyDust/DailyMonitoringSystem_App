@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title DMS - Install Mode Lokal

echo ============================================================
echo   DMS - DAILY MONITORING SYSTEM : INSTALL LOKAL
echo   Folder: "%CD%"
echo ============================================================
echo.
echo Mode lokal memakai database dan data demo sendiri. Database produksi
echo tidak disentuh. Jangan tutup jendela selama proses instalasi.
echo.

rem --- 1. Cari Python 3.10+ (py launcher dulu, lalu python dari PATH) ---
set "PY_BOOT="
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
  if not errorlevel 1 set "PY_BOOT=py -3"
)
if not defined PY_BOOT (
  where python >nul 2>nul
  if not errorlevel 1 (
    python -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
    if not errorlevel 1 set "PY_BOOT=python"
  )
)
if not defined PY_BOOT (
  echo [ERROR] Python 3.10 atau lebih baru tidak ditemukan.
  echo         Install dari https://www.python.org/downloads/
  echo         Saat install, centang "Add python.exe to PATH".
  goto :fail
)
echo [1/5] Python ditemukan:
echo       %PY_BOOT%
%PY_BOOT% --version
if errorlevel 1 goto :fail

rem --- 2. Dependency Python di virtual environment lokal ---
echo.
echo [2/5] Menyiapkan .venv dan dependency Python ...
if not exist ".venv\Scripts\python.exe" (
  %PY_BOOT% -m venv .venv
  if errorlevel 1 goto :fail
)
set "PY=.venv\Scripts\python.exe"
if not exist "%PY%" (
  echo [ERROR] Virtual environment .venv tidak berhasil dibuat.
  goto :fail
)
"%PY%" -m pip install --upgrade pip
if errorlevel 1 goto :fail
"%PY%" -m pip install -r app\requirements.txt
if errorlevel 1 goto :fail

rem --- 3. Dependency frontend React/Vite ---
echo.
echo [3/5] Memeriksa Node.js dan menginstall dependency frontend ...
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js tidak ditemukan. Install Node.js 22 LTS dari https://nodejs.org/
  goto :fail
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm tidak ditemukan. Perbaiki instalasi Node.js lalu ulangi install.bat.
  goto :fail
)
node -e "const v=process.versions.node.split('.').map(Number);const ok=(v[0]===20&&v[1]>=19)||(v[0]===22&&v[1]>=12)||v[0]>22;process.exit(ok?0:1)" >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Versi Node.js tidak didukung Vite. Gunakan Node.js 22 LTS.
  node --version
  goto :fail
)
node --version
if exist "package-lock.json" (
  call npm ci --no-audit --no-fund
) else (
  call npm install --no-audit --no-fund
)
if errorlevel 1 goto :fail

rem --- 4. Database khusus lokal: app\var\dms-lokal.sqlite3 ---
echo.
echo [4/5] Menyiapkan database lokal dan data contoh ...
if not exist "app\var" mkdir "app\var"
set "DMS_DEMO=1"
set "DMS_DB_PATH=app\var\dms-lokal.sqlite3"
"%PY%" app\seed_demo.py
if errorlevel 1 goto :fail

rem --- 5. Build dashboard agar Flask dapat melayani aplikasi lengkap ---
echo.
echo [5/5] Build dashboard React ...
call npm run build
if errorlevel 1 goto :fail

echo.
echo ============================================================
echo   INSTALL LOKAL SELESAI
echo.
echo   Jalankan aplikasi : play.bat
echo   Dashboard         : http://localhost:8000/login
echo   TV                : http://localhost:8000/tv
echo.
echo   Mode              : DMS_DEMO=1 / DATA DUMMY
echo   Database lokal    : app\var\dms-lokal.sqlite3
echo   Login demo        : ^<role^>-^<plant^>-123
echo   Contoh            : admin-snack-123
echo ============================================================
echo.
pause
exit /b 0

:fail
echo.
echo ============================================================
echo   [GAGAL] Install lokal tidak selesai.
echo   Baca pesan error di atas, perbaiki, lalu jalankan install.bat lagi.
echo ============================================================
echo.
pause
exit /b 1
