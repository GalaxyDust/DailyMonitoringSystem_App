"""Autentikasi dashboard DMS berbasis password bersama per role.

Tanpa username: role + plant + password. Password disimpan sebagai hash.
TV tetap memakai endpoint publik yang sudah ada; modul ini melindungi
endpoint dashboard dan administrasi.
"""
from __future__ import annotations

import datetime as dt
import functools
import json
import logging
import os
import secrets
import sqlite3
import threading
import time

from flask import jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

import dms_core as core

logger = logging.getLogger(__name__)

PLANTS = ("Snack", "EP", "NP", "Dairy")
ROLES = ("admin", "pdca", "tl")
# Admin adalah PDCA. Akun "admin" lama tetap dipertahankan untuk kompatibilitas
# data, tetapi seluruh kemampuan administrasi dibuka untuk role PDCA.
ROLES_ADMIN = ("admin", "pdca")


def demo_aktif() -> bool:
    # Delegasi ke definisi kanonis dms_core.mode_demo (Tahap 7: satu sumber).
    return core.mode_demo()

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


# Password awal mode demo: sama untuk semua plant dan semua role (termasuk
# akun admin lama) agar tidak membingungkan di prototipe. TIDAK PERNAH
# dipakai di mode production — akun production dibuat acak/dari env dan
# password demo lama ditukar paksa saat server production menyala.
PASSWORD_AWAL_DEMO = "admin123"


def _password_demo(role: str = "", plant: str = "") -> str:
    return PASSWORD_AWAL_DEMO


def _password_demo_lama(role: str, plant: str) -> str:
    return f"{role}-{plant.lower()}-123"


def _demo_akun(con) -> list[dict]:
    """Password contoh yang boleh ditampilkan di halaman login.

    Hanya mode demo, hanya akun pdca/tl yang password tersimpannya benar-benar
    password contoh bawaan. Akun dengan password dari environment tidak pernah
    ikut — halaman login tidak perlu menebak rumus password di client.
    """
    if not demo_aktif():
        return []
    hasil = []
    for row in con.execute(
        "SELECT role, plant, password_hash FROM akun "
        "WHERE aktif=1 AND role IN ('pdca', 'tl') ORDER BY plant, role"
    ):
        pw = _password_demo()
        if check_password_hash(row["password_hash"], pw):
            hasil.append({"role": row["role"], "plant": row["plant"], "password": pw})
    return hasil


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
    terhapus_audit = bersihkan_audit_lama(con)
    if terhapus_audit:
        logger.info("Retensi audit: %d baris lama dibersihkan", terhapus_audit)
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
        if mode_demo:
            # Samakan password bawaan lama menjadi PASSWORD_AWAL_DEMO.
            # Hanya akun yang hash-nya terbukti masih pola lama yang disentuh;
            # password yang sudah diganti manual lewat menu Akses dibiarkan.
            env_ada = bool(os.environ.get(f"DMS_{role.upper()}_{plant.upper()}_PASSWORD"))
            if (
                not env_ada
                and check_password_hash(akun["password_hash"], _password_demo_lama(role, plant))
                and not check_password_hash(akun["password_hash"], PASSWORD_AWAL_DEMO)
            ):
                con.execute(
                    "UPDATE akun SET password_hash=? WHERE id=?",
                    (generate_password_hash(PASSWORD_AWAL_DEMO), akun["id"]),
                )
                logger.info("Password awal demo %s@%s disamakan ke password demo bersama", role, plant)
            continue
        # Database yang sebelumnya dipakai demo tidak boleh membawa password
        # contoh yang diketahui umum ke mode production.
        if check_password_hash(
            akun["password_hash"], _password_demo()
        ) or check_password_hash(akun["password_hash"], _password_demo_lama(role, plant)):
            con.execute(
                "UPDATE akun SET password_hash=? WHERE id=?",
                (generate_password_hash(password), akun["id"]),
            )
            if sementara:
                akun_sementara.append((role, plant, password))
            logger.info("Password demo %s@%s diganti untuk mode production", role, plant)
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
        logger.info("Password awal production disimpan di %s", path)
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


def _retensi_audit_hari() -> int:
    """Hari retensi audit dari env; 0/tidak valid = tidak pernah dibersihkan."""
    try:
        return max(0, int(os.environ.get("DMS_AUDIT_RETENTION_DAYS", "0")))
    except ValueError:
        return 0


def bersihkan_audit_lama(con, hari: int | None = None) -> int:
    """Hapus baris audit lebih tua dari retensi. Default mati (0 hari)."""
    if hari is None:
        hari = _retensi_audit_hari()
    if hari <= 0:
        return 0
    batas = (dt.datetime.now() - dt.timedelta(days=hari)).strftime("%Y-%m-%d %H:%M:%S")
    cur = con.execute("DELETE FROM audit WHERE waktu < ?", (batas,))
    return cur.rowcount or 0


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
    if not user:
        return None
    # Tahap 8: revalidasi ke database setiap request. Akun yang dinonaktifkan
    # admin harus langsung kehilangan sesi aktifnya (bukan menunggu 12 jam),
    # dan label yang berubah langsung tercermin. Bila database bermasalah
    # sesaat, snapshot sesi tetap dipakai agar lantai produksi tidak terkunci.
    try:
        con = core.connect()
        akun = con.execute(
            "SELECT aktif, label FROM akun WHERE role=? AND plant=?",
            (user.get("role"), user.get("plant")),
        ).fetchone()
        con.close()
    except Exception:
        logger.warning("Revalidasi sesi gagal; memakai snapshot sesi", exc_info=True)
        return user
    if not akun or not akun["aktif"]:
        session.clear()
        return None
    if akun["label"] != user.get("label"):
        user = {**user, "label": akun["label"]}
        session["dms_user"] = user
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
        {"role": role, "plant": plant, "alasan": alasan, "ip": _client_key()}, plant_audit,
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
                {"role": role, "plant": plant, "alasan": "password_atau_akses", "ip": _client_key()}, plant,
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
        demo_akun = _demo_akun(con)
        con.commit()
        con.close()
        return jsonify({
            "ok": True, "user": user, "csrf": session["dms_csrf"],
            "demo": demo_aktif(), "demo_akun": demo_akun,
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
        con = core.connect()
        try:
            demo_akun = _demo_akun(con)
        finally:
            con.close()
        if not user:
            return jsonify({
                "authenticated": False, "demo": demo_aktif(), "demo_akun": demo_akun,
            })
        return jsonify({
            "authenticated": True,
            "user": user,
            "csrf": session.get("dms_csrf"),
            "plants": plants_untuk_user(),
            "demo": demo_aktif(),
            "demo_akun": demo_akun,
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

    @bp.post("/accounts")
    @require_roles(*ROLES_ADMIN)
    @require_csrf
    def buat_akun():
        """Buat akun baru untuk plant sesi ini (satu akun per role per plant).

        Role yang dapat dibuat hanya PDCA/TL; akun admin lama bersifat
        kompatibilitas dan tidak dibuat lewat UI. Password mengikuti
        kebijakan yang sama dengan ganti password manual (minimal 10).
        """
        data = request.get_json(silent=True) or {}
        role = str(data.get("role", "")).lower()
        password = str(data.get("password", ""))
        if role not in ("pdca", "tl"):
            return jsonify({"ok": False, "pesan": "Role hanya boleh PDCA atau TL"}), 400
        if len(password) < 10:
            return jsonify({"ok": False, "pesan": "Password minimal 10 karakter"}), 400
        pengguna = current_user()
        plant = pengguna["plant"]
        label = str(data.get("label", "")).strip()[:60] or f"{role.upper()} {plant}"
        con = core.connect()
        ada = con.execute(
            "SELECT id FROM akun WHERE role=? AND plant=?", (role, plant)).fetchone()
        if ada:
            con.close()
            return jsonify({
                "ok": False,
                "pesan": f"Akun {role.upper()} untuk plant {plant} sudah ada",
            }), 400
        try:
            cur = con.execute(
                "INSERT INTO akun(role,plant,label,password_hash,dibuat_pada) "
                "VALUES(?,?,?,?,?)",
                (role, plant, label, generate_password_hash(password), core.now()),
            )
        except sqlite3.IntegrityError:
            con.close()
            return jsonify({
                "ok": False,
                "pesan": f"Akun {role.upper()} untuk plant {plant} sudah ada",
            }), 400
        tulis_audit(
            con, pengguna["label"], "buat_akun",
            {"akun": label, "role": role}, plant,
        )
        con.commit()
        con.close()
        return jsonify({
            "ok": True,
            "account": {
                "id": cur.lastrowid, "role": role, "plant": plant,
                "label": label, "aktif": True,
            },
        })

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

    @bp.post("/password-saya")
    @require_csrf
    def ganti_password_saya():
        """Pengguna login mengganti password akunnya sendiri (termasuk TL).

        Password TV perangkat plant adalah password dashboard akun plant
        ini, jadi mengganti password di sini sekaligus mengganti password
        TV yang berlaku untuk plant tersebut."""
        pengguna = current_user()
        if not pengguna:
            return jsonify({"ok": False, "pesan": "Sesi berakhir — login ulang"}), 401
        data = request.get_json(silent=True) or {}
        lama = str(data.get("lama", ""))
        baru = str(data.get("baru", ""))
        if len(baru) < 10:
            return jsonify({"ok": False, "pesan": "Password baru minimal 10 karakter"}), 400
        con = core.connect()
        akun = con.execute(
            "SELECT * FROM akun WHERE role=? AND plant=? AND aktif=1",
            (pengguna["role"], pengguna["plant"]),
        ).fetchone()
        if not akun or not check_password_hash(akun["password_hash"], lama):
            con.close()
            return jsonify({"ok": False, "pesan": "Password saat ini tidak benar"}), 400
        con.execute(
            "UPDATE akun SET password_hash=? WHERE id=?",
            (generate_password_hash(baru), akun["id"]),
        )
        tulis_audit(con, pengguna["label"], "ganti_password",
                    {"akun": pengguna["label"], "sendiri": True}, pengguna["plant"])
        con.commit()
        con.close()
        return jsonify({"ok": True})

    @bp.post("/accounts/<int:akun_id>/status")
    @require_roles(*ROLES_ADMIN)
    @require_csrf
    def ubah_status_akun(akun_id: int):
        data = request.get_json(silent=True) or {}
        aktif = 1 if data.get("aktif") else 0
        con = core.connect()
        akun = con.execute("SELECT * FROM akun WHERE id=?", (akun_id,)).fetchone()
        pengguna = current_user()
        if not akun or akun["plant"] != pengguna["plant"]:
            con.close()
            return jsonify({"ok": False, "pesan": "Akun tidak ditemukan"}), 404
        if akun["role"] == "admin" and pengguna["role"] != "admin":
            con.close()
            return jsonify({"ok": False, "pesan": "Akun admin lama hanya dapat diubah oleh admin lama"}), 403
        if not aktif and akun["role"] == pengguna["role"] and akun["label"] == pengguna["label"]:
            con.close()
            return jsonify({
                "ok": False,
                "pesan": "Tidak dapat menonaktifkan akun yang sedang Anda pakai",
            }), 400
        con.execute("UPDATE akun SET aktif=? WHERE id=?", (aktif, akun_id))
        tulis_audit(
            con, current_user()["label"], "ubah_status_akun",
            {"akun": akun["label"], "aktif": bool(aktif)}, current_user()["plant"],
        )
        con.commit()
        con.close()
        return jsonify({"ok": True, "aktif": bool(aktif)})

    return bp