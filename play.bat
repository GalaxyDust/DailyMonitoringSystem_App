@echo off
setlocal EnableExtensions
cd /d "%~dp0"

rem ============================================================
rem   DMS - DAILY MONITORING SYSTEM : JALANKAN
rem
rem   Pemakaian : double-click play.bat          (port 8000)
rem               play.bat 9000                  (port lain)
rem   Berhenti  : CTRL+C di jendela ini
rem   Prasyarat : install.bat sudah dijalankan sekali
rem   URL       : TV lantai  http://localhost:8000/
rem               Admin      http://localhost:8000/admin
rem               Health     http://localhost:8000/healthz
rem ============================================================

rem --- Port (default 8000), harus angka ---
set "PORT=%~1"
if not defined PORT set "PORT=8000"
echo %PORT%| findstr /r "^[0-9][0-9]*$" >nul
if errorlevel 1 (
  echo [WARN] Port "%PORT%" bukan angka - dipakai 8000.
  set "PORT=8000"
)

title DMS - Daily Monitoring System (port %PORT%)

rem --- 0. Pastikan dijalankan dari root repo ---
if not exist "app\server.py" (
  echo [ERROR] play.bat harus berada di ROOT repo ^(sejajar folder app^).
  echo         Folder sekarang: %CD%
  pause
  exit /b 1
)

rem --- 1. Cari Python 3 (sama seperti install.bat) ---
set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (where python >nul 2>nul && set "PY=python")
if not defined PY (
  echo [ERROR] Python 3 tidak ditemukan di PATH. Jalankan install.bat dulu.
  pause
  exit /b 1
)

rem --- 2. Dependency belum terpasang? Jalankan install.bat ---
%PY% -c "import flask" >nul 2>nul
if errorlevel 1 (
  echo Dependency belum terpasang - menjalankan install.bat ...
  call install.bat
  if errorlevel 1 exit /b 1
)

rem --- 3. Frontend belum di-build? Info saja, bukan error ---
if not exist "dist\index.html" (
  echo.
  echo [INFO] dist\index.html belum ada - halaman / akan menampilkan
  echo        TV HTML lama sebagai fallback. Untuk tampilan React,
  echo        jalankan install.bat  ^(butuh Node 20+^).
  echo.
)

rem --- 4. Port sedang dipakai? Berhenti dgn pesan jelas ---
netstat -ano 2>nul | findstr /c:"LISTENING" | findstr /c:":%PORT% " >nul
if not errorlevel 1 (
  echo [ERROR] Port %PORT% sedang dipakai proses lain.
  echo         Lihat PID-nya  :  netstat -ano ^| findstr :%PORT%
  echo         Atau pakai port lain  :  play.bat 9000
  pause
  exit /b 1
)

rem --- 5. Buka browser ~2 detik kemudian (server sempat start) ---
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/"

echo.
echo ============================================================
echo   DMS berjalan di  http://localhost:%PORT%/
echo     TV lantai : http://localhost:%PORT%/
echo     Admin     : http://localhost:%PORT%/admin
echo     Health    : http://localhost:%PORT%/healthz
echo   Bind     : 0.0.0.0:%PORT% - bisa dibuka dari perangkat lain di LAN
echo   Tekan CTRL+C untuk berhenti.
echo ============================================================
echo.
set "PORT=%PORT%"
%PY% app\server.py
set "RC=%errorlevel%"
echo.
echo ------------------------------------------------------------
echo Server berhenti (kode %RC%). Jalankan lagi dengan play.bat
echo ------------------------------------------------------------
pause
exit /b %RC%
