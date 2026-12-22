@echo off
setlocal EnableExtensions
cd /d "%~dp0"

rem --- Port opsional: play.bat [port], default 8000 ---
set "PORT=%~1"
if not defined PORT set "PORT=8000"
echo %PORT%| findstr /r /x "[0-9][0-9]*" >nul
if errorlevel 1 (
  echo [ERROR] Port tidak valid: "%PORT%"
  echo         Contoh: play.bat 8000
  pause
  exit /b 1
)

title DMS - Mode Lokal (port %PORT%)

rem --- Mode lokal selalu memakai data demo dan database terpisah ---
set "DMS_DEMO=1"
set "DMS_DB_PATH=app\var\dms-lokal.sqlite3"
set "PY=.venv\Scripts\python.exe"

rem --- Instalasi otomatis bila script ini dijalankan lebih dulu ---
if not exist "%PY%" (
  echo [INFO] Instalasi lokal belum ada. Menjalankan install.bat ...
  echo.
  call install.bat
  if errorlevel 1 exit /b 1
)
if not exist "%PY%" (
  echo [ERROR] Python virtual environment tidak ditemukan setelah install.
  pause
  exit /b 1
)

"%PY%" -c "import flask, openpyxl, qrcode, PIL" >nul 2>nul
if errorlevel 1 (
  echo [INFO] Dependency Python belum lengkap. Menjalankan install.bat ...
  echo.
  call install.bat
  if errorlevel 1 exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js tidak ditemukan. Jalankan install.bat setelah memasang Node.js 22 LTS.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm tidak ditemukan. Jalankan install.bat setelah memperbaiki Node.js.
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo [INFO] Dependency frontend belum ada. Menjalankan install.bat ...
  echo.
  call install.bat
  if errorlevel 1 exit /b 1
)

rem --- Build setiap start agar tampilan lokal selalu mengikuti source terbaru ---
echo [1/2] Menyiapkan dashboard React ...
call npm run build
if errorlevel 1 (
  echo.
  echo [ERROR] Build dashboard gagal. Jalankan install.bat lalu coba lagi.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo   DMS LOKAL BERJALAN
echo.
echo   Dashboard : http://localhost:%PORT%/login
echo   TV        : http://localhost:%PORT%/tv
echo   Health    : http://localhost:%PORT%/healthz
echo.
echo   Mode      : DMS_DEMO=1 / DATA DUMMY
echo   Database  : app\var\dms-lokal.sqlite3
echo   Login     : admin123 ^(semua role dan plant, mode demo^)
echo.
echo   Tekan CTRL+C untuk berhenti.
echo ============================================================
echo.

rem --- Buka browser setelah server sempat start ---
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/login"

echo [2/2] Menjalankan server produksi (waitress, satu proses) ...
rem Venv lama (dibuat sebelum waitress ada) dipasang otomatis di sini.
"%PY%" -c "import waitress" 2>nul
if errorlevel 1 (
  echo [INFO] Waitress belum terpasang - memasang dependensi Python...
  "%PY%" -m pip install -r "%~dp0app\requirements.txt"
  if errorlevel 1 (
    echo [ERROR] Gagal memasang dependensi. Periksa koneksi internet, lalu jalankan install.bat.
    pause
    exit /b 1
  )
)
set "PYTHONPATH=%~dp0app"
"%PY%" -m waitress --listen=0.0.0.0:%PORT% server:app
if errorlevel 1 (
  echo.
  echo [ERROR] Server lokal berhenti karena kesalahan. Baca pesan di atas.
  pause
  exit /b 1
)
exit /b 0
