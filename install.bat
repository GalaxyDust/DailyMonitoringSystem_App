@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title DMS - Install

rem ============================================================
rem   DMS - DAILY MONITORING SYSTEM : INSTALL
rem
rem   Pemakaian   : double-click install.bat (berada di root repo)
rem   Setelah ini : jalankan  play.bat
rem   Aman ulang  : database yang sudah ada TIDAK ditimpa.
rem   Butuh       : Python 3.10+ (wajib), Node 20+ (opsional,
rem                 untuk tampilan React; tanpa itu TV HTML lama)
rem ============================================================

echo ============================================================
echo   DMS - DAILY MONITORING SYSTEM : INSTALL
echo   Folder: %CD%
echo ============================================================
echo.

rem --- 0. Pastikan dijalankan dari root repo ---
if not exist "app\server.py" goto :bukan_root
if not exist "app\requirements.txt" goto :bukan_root

rem --- 1. Cari Python 3 (py launcher dulu, lalu python dari PATH) ---
set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (where python >nul 2>nul && set "PY=python")
if not defined PY (
  echo [ERROR] Python 3 tidak ditemukan di PATH.
  echo         Install Python 3.10+ dari https://www.python.org/downloads/
  echo         Saat install, CENTANG "Add python.exe to PATH".
  goto :fail
)
echo [1/5] Python ditemukan: %PY%
%PY% --version
if errorlevel 1 goto :fail

rem --- 2. Dependency Python (Flask, openpyxl, qrcode, pillow) ---
echo.
echo [2/5] Menginstall dependency dari app\requirements.txt ...
%PY% -m pip install --upgrade pip --disable-pip-version-check
if errorlevel 1 goto :fail
%PY% -m pip install -r app\requirements.txt --disable-pip-version-check
if errorlevel 1 goto :fail

rem --- 3. Seed database HANYA bila belum ada (tidak menimpa data) ---
echo.
if exist "app\var\dms.sqlite3" (
  echo [3/5] Database app\var\dms.sqlite3 sudah ada - seed DILEWATI.
  echo        Hapus file itu bila ingin seed ulang dari nol.
) else (
  echo [3/5] Database belum ada - seed dari docs\reference ^(read-only^) ...
  %PY% app\seed_demo.py
  if errorlevel 1 goto :fail
)

rem --- 4. Frontend React: npm ci + build ke dist\ (bila Node ada) ---
echo.
where npm >nul 2>nul
if errorlevel 1 (
  echo [4/5] Node/npm TIDAK ditemukan - build frontend DILEWATI.
  echo        Flask tetap jalan dan menampilkan TV HTML lama sebagai
  echo        fallback di http://localhost:8000/
  echo        Untuk tampilan React: install Node 20+ dari
  echo        https://nodejs.org/  lalu jalankan lagi install.bat
) else (
  call npm --version
  echo [4/5] npm ditemukan - menginstall dependency frontend ...
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto :fail
  echo [4/5] Build frontend ke dist\ ...
  call npm run build
  if errorlevel 1 goto :fail
  if not exist "dist\index.html" (
    echo [4/5] PERINGATAN: dist\index.html tidak terbentuk.
    goto :fail
  )
)

rem --- 5. Selesai ---
echo.
echo ============================================================
echo   INSTALL SELESAI
echo   Jalankan aplikasi : play.bat
echo   Lalu buka         : http://localhost:8000/
echo   (Port lain        : play.bat 9000)
echo   Hal. admin / data : http://localhost:8000/admin
echo ============================================================
echo.
pause
exit /b 0

:bukan_root
echo [ERROR] install.bat harus berada di ROOT repo ^(sejajar folder app^).

echo         File app\server.py tidak ditemukan dari: %CD%
echo         Pindahkan install.bat ke root repo, atau cd ke root repo
echo         lalu jalankan  install.bat  lagi.
goto :fail

:fail
echo.
echo [GAGAL] Install tidak selesai. Baca pesan error di atas.
pause
exit /b 1
