@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title DMS - Install

echo ============================================================
echo   DMS - DAILY MONITORING SYSTEM : INSTALL
echo   Folder: %CD%
echo ============================================================
echo.

rem --- 1. Cari Python 3 (py launcher dulu, lalu python dari PATH) ---
set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (where python >nul 2>nul && set "PY=python")
if not defined PY (
  echo [ERROR] Python 3 tidak ditemukan di PATH.
  echo         Install Python 3.10+ dari https://www.python.org/downloads/
  echo         Saat install, centang "Add python.exe to PATH".
  goto :fail
)
echo [1/5] Python ditemukan: %PY%
%PY% --version
if errorlevel 1 goto :fail

rem --- 2. Install dependency Python (requirements aplikasi) ---
echo.
echo [2/5] Menginstall dependency dari app\requirements.txt ...
%PY% -m pip install --upgrade pip
if errorlevel 1 goto :fail
%PY% -m pip install -r app\requirements.txt
if errorlevel 1 goto :fail

rem --- 3. Seed database HANYA bila belum ada (tidak menimpa data) ---
echo.
if exist "app\var\dms.sqlite3" (
  echo [3/5] Database app\var\dms.sqlite3 sudah ada - seed DILEWATI.
  echo        (Hapus file itu dulu bila ingin seed ulang dari nol.)
) else (
  echo [3/5] Database belum ada - seed dari docs\reference (read-only) ...
  %PY% app\seed_demo.py
  if errorlevel 1 goto :fail
)

rem --- 4. Frontend (React): npm ci + build dist/ bila Node tersedia ---
echo.
where npm >nul 2>nul
if errorlevel 1 (
  echo [4/5] Node/npm TIDAK ditemukan - build frontend DILEWATI.
  echo        Flask tetap jalan dan akan menampilkan TV HTML lama
  echo        sebagai fallback. Untuk tampilan React:
  echo          install Node 20+ dari https://nodejs.org/ lalu jalankan lagi
  echo          install.bat  (atau manual: npm ci ^&^& npm run build)
) else (
  echo [4/5] npm ditemukan - menginstall dependency frontend ...
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto :fail
  echo [4/5] Build frontend ke dist/ ...
  call npm run build
  if errorlevel 1 goto :fail
)

rem --- 5. Selesai ---
echo.
echo ============================================================
echo   INSTALL SELESAI
echo   Jalankan aplikasi dengan : play.bat
echo   Lalu buka               : http://localhost:8000
echo   (Ganti port: play.bat 9000)
echo ============================================================
echo.
pause
exit /b 0

:fail
echo.
echo [GAGAL] Install tidak selesai. Baca pesan error di atas.
pause
exit /b 1
