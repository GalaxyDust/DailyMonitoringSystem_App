"""Autentikasi dashboard DMS berbasis password bersama per role.

Tanpa username: role + plant + password. Password disimpan sebagai hash.
TV tetap memakai endpoint publik yang sudah ada; modul ini melindungi
endpoint dashboard dan administrasi.
"""
from __future__ import annotations

import datetime as dt
import functools
import json
import os
import secrets
import sqlite3
import threading
import time

from flask import jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

import dms_core as core

PLANTS = ("Snack", "EP", "NP", "Dairy")
ROLES = ("admin", "pdca", "tl")
# Admin adalah PDCA. Akun "admin" lama tetap dipertahankan untuk kompatibilitas
# data, tetapi seluruh kemampuan administrasi dibuka untuk role PDCA.
ROLES_ADMIN = ("admin", "pdca")


def demo_aktif() -> bool:
    return os.environ.get("DMS_DEMO", "1") == "1"

SCHEMA = """
CREATE TABLE IF NOT EXISTS akun (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    plant TEXT NOT NULL,
    label TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    aktif INTEGER NOT NULL DEFAULT 1,
    dibuat_pada TEXT,
    login_terakhir TEXT,
    UNIQUE(role, plant)
);
CREATE TABLE IF NOT EXISTS manual_kasus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plant TEXT NOT NULL,
    line TEXT,
    divisi TEXT NOT NULL,
    tanggal TEXT NOT NULL,
    shift TEXT,
    lbn TEXT,
    masalah TEXT NOT NULL,
    sebab TEXT,
    tindakan TEXT,
    pic TEXT,
    due TEXT,
    status TEXT DEFAULT 'OPEN',
    progress TEXT,
    extras TEXT,
    sumber TEXT NOT NULL DEFAULT 'manual',
    dibuat_oleh TEXT,
    diubah_pada TEXT,
    terhapus INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_manual_plant_tanggal
    ON manual_kasus(plant, tanggal, divisi);
CREATE TABLE IF NOT EXISTS upload_batch (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plant TEXT NOT NULL,
    divisi TEXT,
    nama_file TEXT,
    status TEXT NOT NULL,
    total INTEGER DEFAULT 0,
    valid INTEGER DEFAULT 0,
    invalid INTEGER DEFAULT 0,
    dibuat_oleh TEXT,
    dibuat_pada TEXT,
    rinci TEXT
);
CREATE TABLE IF NOT EXISTS pegawai (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plant TEXT NOT NULL,
    line TEXT DEFAULT '*',
    nama TEXT NOT NULL,
    bagian TEXT DEFAULT '',
    aktif INTEGER NOT NULL DEFAULT 1,
    UNIQUE(plant, line, nama)
);
CREATE TABLE IF NOT EXISTS lini (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plant TEXT NOT NULL,
    nama TEXT NOT NULL,
    aktif INTEGER NOT NULL DEFAULT 1,
    urutan INTEGER NOT NULL DEFAULT 0,
    asal TEXT,
    UNIQUE(plant, nama)
);
"""

_LOGIN_LOCK = threading.Lock()
_LOGIN_FAILURES: dict[str, list[float]] = {}


def _secret_key() -> str:
    nilai = os.environ.get("DMS_SECRET_KEY")
    if nilai:
        return nilai
    folder = os.path.join(core.ROOT, "app", "var")
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, ".secret_key")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return f.read().strip()
    nilai = secrets.token_hex(32)
    with open(path, "w", encoding="utf-8") as f:
        f.write(nilai)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return nilai


def _password_demo(role: str, plant: str) -> str:
    return f"{role}-{plant.lower()}-123"


def _akun_awal() -> list[tuple[str, str, str, str, bool]]:
    """Akun awal terikat plant. Password wajib diganti sebelum dipublikasi.

    Satu akun = satu role + satu plant. Tidak ada akun laporan lintas plant.
    Mode demo memakai password contoh yang terdokumentasi. Di luar demo,
    password yang tidak diberikan lewat environment dibuat acak dan disimpan
    sekali ke file server berizin terbatas — bukan default yang diketahui umum.
    """
    rows = []
    for plant in PLANTS:
        kode = plant.upper()
        slug = plant.lower()
        for role, label in (("admin", "Admin"), ("pdca", "PDCA"), ("tl", "TL")):
            nama_env = f"DMS_{role.upper()}_{kode}_PASSWORD"
            password = os.environ.get(nama_env)
            sementara = False
            if not password:
                if demo_aktif():
                    password = _password_demo(role, plant)
                else:
                    password = secrets.token_urlsafe(12)
                    sementara = True
            rows.append((role, plant, f"{label} {plant}", password, sementara))
    return rows


def _migrasi_bagian(con) -> None:
    """Tambahkan bagian/departemen pada master dan absensi, lalu rapikan nama.

    Nama disimpan dalam huruf kapital agar daftar absensi dan master konsisten.
    ``UPDATE OR IGNORE`` menjaga baris lama yang bentrok karena perbedaan huruf
    besar/kecil; data aslinya tidak dihapus.
    """
    for tabel in ("pegawai", "absensi"):
        kolom = {r[1] for r in con.execute(f"PRAGMA table_info({tabel})")}
        if "bagian" not in kolom:
            con.execute(f"ALTER TABLE {tabel} ADD COLUMN bagian TEXT DEFAULT ''")
    try:
        con.execute(
            "UPDATE OR IGNORE pegawai SET nama=UPPER(TRIM(nama)), "
            "bagian=UPPER(TRIM(COALESCE(bagian,'')))"
        )
        con.execute(
            "UPDATE OR IGNORE absensi SET nama=UPPER(TRIM(nama)), "
            "bagian=UPPER(TRIM(COALESCE(bagian,'')))"
        )
    except sqlite3.IntegrityError:
        pass
    # Backfill bagian absensi lama dari master pegawai, tanpa menimpa isian QR.
    for row in con.execute(
        "SELECT a.rowid AS rid, a.nama, s.plant FROM absensi a "
        "JOIN sesi s ON s.sesi_id=a.sesi_id WHERE COALESCE(a.bagian,'')=''"
    ).fetchall():
        bagian = core.bagian_pegawai(con, row["plant"], row["nama"])
        if bagian:
            con.execute("UPDATE absensi SET bagian=? WHERE rowid=?", (bagian, row["rid"]))
    con.commit()


def init_schema(con) -> None:
    """Buat tabel milik dashboard tanpa membuat akun atau sesi login."""
    con.executescript(SCHEMA)
    _migrasi_bagian(con)


def init_auth(app) -> None:
    app.config.update(
        SECRET_KEY=_secret_key(),
        SESSION_COOKIE_NAME="dms_session",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("DMS_HTTPS", "0") == "1",
        PERMANENT_SESSION_LIFETIME=dt.timedelta(hours=12),
        MAX_CONTENT_LENGTH=6 * 1024 * 1024,
    )
    con = core.connect()
    init_schema(con)
    try:
        con.execute("ALTER TABLE audit ADD COLUMN plant TEXT")
    except sqlite3.OperationalError:
        pass
    # Migrasi database prototipe: line dan sesi lama berasal dari mode demo.
    # Instalasi baru tetap memakai default produksi pada kolom mode sesi.
    kolom_lini = {r[1] for r in con.execute("PRAGMA table_info(lini)")}
    if "asal" not in kolom_lini:
        con.execute("ALTER TABLE lini ADD COLUMN asal TEXT")
        con.execute("UPDATE lini SET asal='demo'")
    kolom_sesi = {r[1] for r in con.execute("PRAGMA table_info(sesi)")}
    if "mode" not in kolom_sesi:
        con.execute("ALTER TABLE sesi ADD COLUMN mode TEXT NOT NULL DEFAULT 'demo'")
    mode_demo = demo_aktif()
    akun_sementara = []
    for role, plant, label, password, sementara in _akun_awal():
        akun = con.execute(
            "SELECT id,password_hash FROM akun WHERE role=? AND plant=?", (role, plant)
        ).fetchone()
        if not akun:
            con.execute(
                "INSERT INTO akun(role,plant,label,password_hash,dibuat_pada) "
                "VALUES(?,?,?,?,?)",
                (role, plant, label, generate_password_hash(password), core.now()),
            )
            if sementara:
                akun_sementara.append((role, plant, password))
            continue
        # Database yang sebelumnya dipakai demo tidak boleh membawa password
        # contoh yang diketahui umum ke mode production.
        if not mode_demo and check_password_hash(
            akun["password_hash"], _password_demo(role, plant)
        ):
            con.execute(
                "UPDATE akun SET password_hash=? WHERE id=?",
                (generate_password_hash(password), akun["id"]),
            )
            if sementara:
                akun_sementara.append((role, plant, password))
            print(f"[AUTH] Password demo {role}@{plant} diganti untuk mode production")
    if akun_sementara:
        folder = os.path.join(core.ROOT, "app", "var")
        os.makedirs(folder, exist_ok=True)
        path = os.path.join(folder, "akun-awal.txt")
        with open(path, "w", encoding="utf-8") as f:
            for role, plant, password in akun_sementara:
                f.write(f"{role}@{plant}\t{password}\n")
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
        print(f"[AUTH] Password awal production disimpan di {path}")
    # Tidak ada lagi akun global lintas plant.
    con.execute("DELETE FROM akun WHERE plant='*'")
    if mode_demo:
        # Line 9/10 hanya seed prototipe. Production wajib memakai master line
        # hasil discovery/migrasi, bukan line karangan aplikasi.
        for plant in PLANTS:
            for urutan, line in enumerate(("Line 9", "Line 10"), 1):
                con.execute(
                    "INSERT OR IGNORE INTO lini(plant,nama,aktif,urutan,asal) "
                    "VALUES(?,?,1,?,'demo')",
                    (plant, line, urutan),
                )
        con.execute("UPDATE lini SET aktif=1 WHERE asal='demo'")
    else:
        # Master produksi dan line seed tidak boleh tercampur saat satu file
        # database dipakai bergantian untuk demo dan production.
        con.execute("UPDATE lini SET aktif=0 WHERE asal='demo'")
    con.commit()
    con.close()
    app.register_blueprint(auth_blueprint())


def tulis_audit(con, pelaku: str, aksi: str, rinci, plant: str | None = None) -> None:
    con.execute(
        "INSERT INTO audit(waktu,pelaku,aksi,rinci,plant) VALUES(?,?,?,?,?)",
        (
            core.now(),
            pelaku,
            aksi,
            rinci if isinstance(rinci, str) else json.dumps(rinci, ensure_ascii=False),
            plant,
        ),
    )


def current_user() -> dict | None:
    user = session.get("dms_user")
    # Sesi lama dengan plant '*' tidak lagi valid: satu sesi = satu plant.
    if user and user.get("plant") not in PLANTS:
        session.clear()
        return None
    return user


def require_auth(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        if not current_user():
            return jsonify({"ok": False, "pesan": "Silakan login terlebih dahulu"}), 401
        return fn(*args, **kwargs)

    return wrapper


def require_roles(*roles):
    def deco(fn):
        @functools.wraps(fn)
        @require_auth
        def wrapper(*args, **kwargs):
            if current_user()["role"] not in roles:
                return jsonify({"ok": False, "pesan": "Akses role tidak diizinkan"}), 403
            return fn(*args, **kwargs)

        return wrapper

    return deco


def require_csrf(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        token = session.get("dms_csrf")
        if not token or request.headers.get("X-CSRF-Token") != token:
            return jsonify({"ok": False, "pesan": "Token keamanan tidak valid"}), 403
        return fn(*args, **kwargs)

    return wrapper


def plant_diizinkan(plant: str) -> bool:
    """Isolasi ketat: role apa pun hanya boleh mengakses plant pada sesinya."""
    user = current_user()
    if not user:
        return False
    return user.get("plant") == plant


def plants_untuk_user() -> list[str]:
    user = current_user()
    if not user:
        return []
    return [user["plant"]]


def _client_key() -> str:
    return request.headers.get("X-Forwarded-For", request.remote_addr or "?").split(",")[0].strip()


def _terlalu_banyak_percobaan(kunci: str) -> bool:
    sekarang = time.time()
    with _LOGIN_LOCK:
        riwayat = [t for t in _LOGIN_FAILURES.get(kunci, []) if sekarang - t < 300]
        _LOGIN_FAILURES[kunci] = riwayat
        return len(riwayat) >= 8


def _catat_gagal(kunci: str) -> None:
    with _LOGIN_LOCK:
        _LOGIN_FAILURES.setdefault(kunci, []).append(time.time())


def _audit_login_gagal(role: str, plant: str, alasan: str) -> None:
    """Jejak kegagalan tanpa menyimpan password atau membuat plant baru."""
    plant_audit = plant if plant in PLANTS else None
    con = core.connect()
    tulis_audit(
        con, f"{role or 'anonim'}@{plant or '?'}", "login_gagal",
        {"role": role, "plant": plant, "alasan": alasan}, plant_audit,
    )
    con.commit()
    con.close()


def auth_blueprint():
    from flask import Blueprint

    bp = Blueprint("auth", __name__, url_prefix="/api/auth")

    @bp.post("/login")
    def login():
        data = request.get_json(silent=True) or {}
        role = str(data.get("role", "")).lower()
        plant = data.get("plant", "*")
        password = str(data.get("password", ""))
        kunci = f"{_client_key()}:{role}:{plant}"
        if _terlalu_banyak_percobaan(kunci):
            return jsonify({"ok": False, "pesan": "Terlalu banyak percobaan. Coba lagi 5 menit."}), 429
        if role not in ROLES or plant not in PLANTS:
            _audit_login_gagal(role, plant, "role_atau_plant_tidak_valid")
            return jsonify({"ok": False, "pesan": "Role atau plant tidak valid"}), 400
        con = core.connect()
        # Semua role memakai akun yang terikat plant. Tidak ada akun '*'.
        akun = con.execute(
            "SELECT * FROM akun WHERE role=? AND plant=? AND aktif=1", (role, plant)
        ).fetchone()
        if not akun or not check_password_hash(akun["password_hash"], password):
            _catat_gagal(kunci)
            tulis_audit(
                con, f"{role}@{plant}", "login_gagal",
                {"role": role, "plant": plant, "alasan": "password_atau_akses"}, plant,
            )
            con.commit()
            con.close()
            return jsonify({"ok": False, "pesan": "Password salah atau akses tidak aktif"}), 401
        with _LOGIN_LOCK:
            _LOGIN_FAILURES.pop(kunci, None)
        session.clear()
        user = {"role": role, "plant": plant, "label": akun["label"]}
        session["dms_user"] = user
        session["dms_csrf"] = secrets.token_urlsafe(24)
        session.permanent = True
        con.execute("UPDATE akun SET login_terakhir=? WHERE id=?", (core.now(), akun["id"]))
        tulis_audit(con, akun["label"], "login", {"role": role, "plant": plant}, plant)
        con.commit()
        con.close()
        return jsonify({
            "ok": True, "user": user, "csrf": session["dms_csrf"],
            "demo": demo_aktif(),
        })

    @bp.post("/logout")
    @require_auth
    @require_csrf
    def logout():
        user = current_user()
        con = core.connect()
        tulis_audit(con, user["label"], "logout", {}, user["plant"])
        con.commit()
        con.close()
        session.clear()
        return jsonify({"ok": True})

    @bp.get("/me")
    def me():
        user = current_user()
        if not user:
            return jsonify({"authenticated": False, "demo": demo_aktif()})
        return jsonify({
            "authenticated": True,
            "user": user,
            "csrf": session.get("dms_csrf"),
            "plants": plants_untuk_user(),
            "demo": demo_aktif(),
        })

    @bp.get("/accounts")
    @require_roles(*ROLES_ADMIN)
    def accounts():
        con = core.connect()
        pengguna = current_user()
        rows = [dict(r) for r in con.execute(
            "SELECT id,role,plant,label,aktif,dibuat_pada,login_terakhir FROM akun "
            "WHERE plant=? AND (role<>'admin' OR ?='admin') ORDER BY role,plant",
            (pengguna["plant"], pengguna["role"]),
        )]
        con.close()
        return jsonify({"ok": True, "accounts": rows})

    @bp.post("/accounts/<int:akun_id>/password")
    @require_roles(*ROLES_ADMIN)
    @require_csrf
    def ganti_password(akun_id: int):
        data = request.get_json(silent=True) or {}
        password = str(data.get("password", ""))
        if len(password) < 10:
            return jsonify({"ok": False, "pesan": "Password baru minimal 10 karakter"}), 400
        con = core.connect()
        akun = con.execute("SELECT * FROM akun WHERE id=?", (akun_id,)).fetchone()
        pengguna = current_user()
        if not akun or akun["plant"] != pengguna["plant"]:
            con.close()
            return jsonify({"ok": False, "pesan": "Akun tidak ditemukan"}), 404
        if akun["role"] == "admin" and pengguna["role"] != "admin":
            con.close()
            return jsonify({"ok": False, "pesan": "Akun admin lama hanya dapat diubah oleh admin lama"}), 403
        con.execute(
            "UPDATE akun SET password_hash=? WHERE id=?",
            (generate_password_hash(password), akun_id),
        )
        tulis_audit(con, current_user()["label"], "ganti_password", {"akun": akun["label"]}, current_user()["plant"])
        con.commit()
        con.close()
        return jsonify({"ok": True})

    return bp