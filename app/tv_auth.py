"""Kredensial TV per plant dan kemampuan QR per sesi.

TV adalah perangkat bersama di lantai produksi, jadi identitasnya berasal dari
token yang terikat ke plant — bukan dari parameter ?plant= pada URL. QR hanya
membawa token sesi yang berlaku sepanjang hari tanggal sesinya; token itu tidak dapat dipakai untuk
membaca state TV atau sesi lain.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import logging
import os
import secrets

from flask import request
from werkzeug.security import check_password_hash

import auth
import dms_core as core

logger = logging.getLogger(__name__)

TV_COOKIE = "dms_tv"

# QR berlaku sepanjang hari tanggal sesi (berakhir 23:59:59) untuk semua
# shift — tidak ada jam tutup per shift. Besok dibuat sesi dan token baru,
# jadi QR selalu berganti tiap hari. Kolom qr_expires_at menyimpan akhir
# hari tanggal sesi tersebut; env DMS_QR_BATAS_SHIFT_* lama tidak dipakai.

SCHEMA = """
CREATE TABLE IF NOT EXISTS tv_kredensial (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plant TEXT NOT NULL,
    label TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    aktif INTEGER NOT NULL DEFAULT 1,
    dibuat_pada TEXT,
    berlaku_sampai TEXT,
    terakhir_dipakai TEXT
);
CREATE INDEX IF NOT EXISTS ix_tv_kredensial_plant
    ON tv_kredensial(plant, aktif);
"""


def _demo() -> bool:
    # Delegasi ke definisi kanonis dms_core.mode_demo (Tahap 7: satu sumber).
    return core.mode_demo()


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _slug(plant: str) -> str:
    return plant.lower().replace(" ", "-")


def token_demo(plant: str) -> str | None:
    """Token yang memang boleh diketahui untuk demo/lingkungan terkonfigurasi."""
    return os.environ.get(f"DMS_TV_{plant.upper()}_TOKEN") or (
        f"tv-{_slug(plant)}-123" if _demo() else None
    )


def _expiry(jam: int | None) -> str | None:
    if jam is None:
        return None
    return (dt.datetime.now() + dt.timedelta(hours=jam)).strftime("%Y-%m-%d %H:%M:%S")


def _hidup(row) -> bool:
    if not row or not row["aktif"]:
        return False
    return not row["berlaku_sampai"] or row["berlaku_sampai"] >= core.now()


def _pastikan_token(con, plant: str, token: str, label: str, jam: int | None = None) -> None:
    con.execute(
        "INSERT INTO tv_kredensial(plant,label,token_hash,aktif,dibuat_pada,berlaku_sampai) "
        "VALUES(?,?,?,1,?,?) "
        "ON CONFLICT(token_hash) DO UPDATE SET aktif=1, plant=excluded.plant, "
        "label=excluded.label, berlaku_sampai=excluded.berlaku_sampai",
        (plant, label, _hash(token), core.now(), _expiry(jam)),
    )


def nonaktifkan_token_demo_bawaan(con, plant: str) -> None:
    """Cabut token demo yang diketahui umum saat berjalan di produksi.

    Database prototipe dapat dipakai ulang untuk produksi. Token
    ``tv-<plant>-123`` tidak boleh tetap aktif karena nilai itu dipublikasikan
    untuk demo. Token yang sengaja dipasang lewat environment tidak disentuh.
    """
    if _demo() or os.environ.get(f"DMS_TV_{plant.upper()}_TOKEN"):
        return
    token = f"tv-{_slug(plant)}-123"
    con.execute(
        "UPDATE tv_kredensial SET aktif=0 WHERE plant=? AND token_hash=?",
        (plant, _hash(token)),
    )


def init_tv_auth() -> None:
    """Siapkan tabel token TV dan kolom kedaluwarsa QR.

    Di luar mode demo, token awal dibuat acak dan disimpan sekali ke berkas
    berizin 600 di app/var. Token tidak pernah ditulis ke log.
    """
    con = core.connect()
    con.executescript(SCHEMA)
    for ddl in (
        "ALTER TABLE sesi ADD COLUMN qr_expires_at TEXT",
        "ALTER TABLE sesi ADD COLUMN qr_revoked_at TEXT",
    ):
        try:
            con.execute(ddl)
        except Exception:
            pass
    con.execute("CREATE INDEX IF NOT EXISTS ix_sesi_token ON sesi(token)")
    # Satu token hanya boleh menunjuk satu sesi. Database prototipe lama bisa
    # memiliki token ganda; putar token yang lebih lama sebelum indeks unik
    # dipasang agar QR hari ini tidak pernah menimpa sesi lain.
    ganda = con.execute(
        "SELECT token FROM sesi WHERE token IS NOT NULL AND token<>'' "
        "GROUP BY token HAVING COUNT(*) > 1"
    ).fetchall()
    for baris in ganda:
        sesi_ids = [r["sesi_id"] for r in con.execute(
            "SELECT sesi_id FROM sesi WHERE token=? ORDER BY dibuka_pada DESC",
            (baris["token"],),
        )]
        for sesi_id in sesi_ids[1:]:
            con.execute(
                "UPDATE sesi SET token=? WHERE sesi_id=?",
                (secrets.token_urlsafe(16), sesi_id),
            )
    try:
        con.execute("CREATE UNIQUE INDEX IF NOT EXISTS ux_sesi_token ON sesi(token)")
    except Exception:
        # Data lama yang tidak dapat dideduplikasi tidak boleh mematikan server;
        # validasi tanggal di cari_qr() tetap menjadi pengaman utama.
        pass
    con.execute(
        "UPDATE tv_kredensial SET aktif=0 "
        "WHERE berlaku_sampai IS NOT NULL AND berlaku_sampai < ?", (core.now(),),
    )
    for plant in auth.PLANTS:
        nonaktifkan_token_demo_bawaan(con, plant)
        aktif = con.execute(
            "SELECT COUNT(*) c FROM tv_kredensial WHERE plant=? AND aktif=1", (plant,)
        ).fetchone()["c"]
        if aktif:
            # Token yang sudah dipasang/dirotasi tidak dihidupkan kembali oleh
            # konfigurasi awal saat server restart.
            continue
        token = token_demo(plant)
        if token:
            _pastikan_token(con, plant, token, "Token lingkungan/demo")
            continue
        token = f"tv-{_slug(plant)}-{secrets.token_urlsafe(24)}"
        _pastikan_token(con, plant, token, "Token awal server")
        folder = os.path.join(core.ROOT, "app", "var")
        os.makedirs(folder, exist_ok=True)
        path = os.path.join(folder, f"tv-token-{_slug(plant)}.txt")
        with open(path, "w", encoding="utf-8") as f:
            f.write(token + "\n")
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
        logger.info("Token awal %s disimpan di %s", plant, path)
    con.commit()
    con.close()


def _password_dashboard(token: str, plant_hint: str | None = None) -> dict | None:
    """Password TV adalah password dashboard akun aktif pada plant terkait.

    Bila password yang sama dipakai beberapa plant (misalnya demo), petunjuk
    plant dari perangkat TV (header X-TV-Plant / parameter plant) menentukan
    plantnya; tanpa petunjuk dipakai urutan plant kanonis.
    """
    hint = (plant_hint or "").strip()
    con = core.connect()
    try:
        if hint in auth.PLANTS:
            rows = con.execute(
                "SELECT role,plant,label,password_hash FROM akun "
                "WHERE aktif=1 AND plant=?", (hint,),
            ).fetchall()
        else:
            rows = con.execute(
                "SELECT role,plant,label,password_hash FROM akun WHERE aktif=1"
            ).fetchall()
    except Exception:
        return None
    finally:
        con.close()
    cocok = [dict(r) for r in rows
             if check_password_hash(r["password_hash"], token)]
    if not cocok:
        return None
    def _urutan(r):
        return auth.PLANTS.index(r["plant"]) if r["plant"] in auth.PLANTS else 99
    terpilih = min(cocok, key=_urutan)
    return {
        "id": None, "plant": terpilih["plant"], "label": terpilih["label"],
        "aktif": 1, "via": "password-dashboard",
    }


def validasi_token(token: str | None, sentuh: bool = True,
                   plant_hint: str | None = None) -> dict | None:
    token = (token or "").strip()
    if not token:
        return None
    con = core.connect()
    row = con.execute(
        "SELECT * FROM tv_kredensial WHERE token_hash=?", (_hash(token),)
    ).fetchone()
    if _hidup(row) and row["plant"] in auth.PLANTS:
        hasil = dict(row)
        if sentuh:
            con.execute(
                "UPDATE tv_kredensial SET terakhir_dipakai=? WHERE id=?",
                (core.now(), row["id"]),
            )
            con.commit()
        con.close()
        return hasil
    con.close()
    # Token acak lama tetap didahulukan; password dashboard adalah
    # kredensial TV kedua yang disengaja (mudah diingat dan diatur TL).
    return _password_dashboard(token, plant_hint)


def terbitkan(plant: str, label: str, jam: int | None = 12) -> str:
    """Token sementara untuk pengguna dashboard yang membuka halaman TV."""
    token = f"tv-{_slug(plant)}-{secrets.token_urlsafe(24)}"
    con = core.connect()
    _pastikan_token(con, plant, token, label, jam=jam)
    con.commit()
    con.close()
    return token


def rotasi(plant: str, label: str = "Token TV") -> str:
    """Cabut token lama plant ini lalu buat satu token baru (ditampilkan sekali)."""
    token = f"tv-{_slug(plant)}-{secrets.token_urlsafe(24)}"
    con = core.connect()
    con.execute("UPDATE tv_kredensial SET aktif=0 WHERE plant=?", (plant,))
    _pastikan_token(con, plant, token, label)
    con.commit()
    con.close()
    return token


def daftar(plant: str) -> list[dict]:
    con = core.connect()
    rows = [dict(r) for r in con.execute(
        "SELECT id,plant,label,aktif,dibuat_pada,berlaku_sampai,terakhir_dipakai "
        "FROM tv_kredensial WHERE plant=? ORDER BY id DESC LIMIT 30", (plant,),
    )]
    con.close()
    return rows


def token_dari_header() -> str:
    return request.headers.get("X-TV-Token", "").strip()


def konteks_baca() -> dict | None:
    """Konteks baca display (GET): token TV > sesi dashboard > URL terbuka.

    Tampilan TV adalah papan baca di lantai produksi: tanpa kredensial apa
    pun ia tetap boleh tampil bila plant disebut lewat ?plant= yang sah.
    Kredensial yang sah selalu menang (plant dikunci token/sesi), sehingga
    token lama yang masih hidup tetap berfungsi persis seperti sebelumnya;
    token habis cukup diabaikan. Jalur mutasi TIDAK memakai fungsi ini —
    lihat konteks_mutasi_tv() yang tetap wajib token/sesi login.
    """
    token = token_dari_header() or request.cookies.get(TV_COOKIE, "")
    kredensial = validasi_token(
        token, plant_hint=request.headers.get("X-TV-Plant") or request.args.get("plant")
    )
    if kredensial:
        return {"plant": kredensial["plant"], "via": "tv", "token": token,
                "kredensial": kredensial}
    user = auth.current_user()
    if user:
        return {"plant": user["plant"], "via": "dashboard", "token": None, "user": user}
    plant = (request.args.get("plant") or "").strip()
    if plant in auth.PLANTS:
        return {"plant": plant, "via": "terbuka", "token": None}
    return None


def konteks_mutasi_tv() -> dict | None:
    """Mutasi TV wajib memakai header token; cookie saja tidak cukup (CSRF)."""
    token = token_dari_header()
    kredensial = validasi_token(
        token, plant_hint=request.headers.get("X-TV-Plant")
    )
    if not kredensial:
        return None
    return {"plant": kredensial["plant"], "via": "tv", "token": token,
            "kredensial": kredensial}


def line_valid(con, plant: str, line: str) -> bool:
    if line == "*":
        return True
    return con.execute(
        "SELECT 1 FROM lini WHERE plant=? AND nama=? AND aktif=1", (plant, line)
    ).fetchone() is not None


def batas_qr(tanggal: str | None, shift: str | None = None) -> dt.datetime:
    """Akhir hari tanggal sesi — QR terbuka sepanjang hari itu, semua shift.

    Parameter shift dipertahankan agar pemanggil lama tetap kompatibel,
    tetapi tidak lagi menentukan jam tutup.
    """
    try:
        hari = dt.date.fromisoformat(str(tanggal))
    except (TypeError, ValueError):
        hari = dt.date.today()
    return dt.datetime.combine(hari, dt.time(23, 59, 59))


def expiry_qr(tanggal: str | None = None, shift: str | None = "1") -> str:
    """String batas QR; tetap kompatibel dengan pemanggil lama."""
    return batas_qr(tanggal or dt.date.today().isoformat(), shift).strftime(
        "%Y-%m-%d %H:%M:%S"
    )


def qr_masih_buka(tanggal: str | None, shift: str | None = None, sekarang=None) -> bool:
    """QR hanya "masih buka" pada tanggal sesinya sendiri (hari ini)."""
    sekarang = sekarang or dt.datetime.now()
    try:
        hari = dt.date.fromisoformat(str(tanggal))
    except (TypeError, ValueError):
        hari = sekarang.date()
    return sekarang.date() == hari


def qr_aktif(sesi, sekarang=None) -> bool:
    """QR sesi aktif hanya pada tanggal sesinya sendiri (hari ini).

    Tidak ada jam tutup per shift: QR terbuka sejak sesi dibuat sampai
    akhir hari tanggal sesi, lalu diganti sesi/token baru keesokan hari.
    Isi kolom qr_expires_at (akhir hari itu) tidak menutup QR di tengah
    hari — kolom tersebut hanya catatan batas akhir hari.
    """
    if not sesi:
        return False
    sekarang = sekarang or dt.datetime.now()
    if not qr_masih_buka(sesi.get("tanggal"), sesi.get("shift"), sekarang):
        return False
    if sesi.get("qr_revoked_at"):
        return False
    return True


def cari_qr(con, token: str | None):
    """Kembalikan (sesi, status): ok | tidak_ditemukan | kedaluwarsa.

    QR adalah capability untuk satu sesi pada satu hari: berlaku sepanjang
    hari tanggal sesi, tanpa jam tutup per shift. Tanggal sesi harus sama
    dengan tanggal server hari ini; besok dibuat sesi dan token baru.
    Dengan begitu QR kemarin tidak dapat dipakai lagi besok meskipun
    tokennya masih tersimpan di riwayat perangkat atau screenshot.
    """
    token = (token or "").strip()
    if not token:
        return None, "tidak_ditemukan"
    mode = "demo" if _demo() else "produksi"
    row = con.execute(
        "SELECT * FROM sesi WHERE token=? AND mode=?", (token, mode)
    ).fetchone()
    if not row:
        return None, "tidak_ditemukan"
    sesi = dict(row)
    # Sesi "semua line" dari versi lama tidak memenuhi capability QR
    # plant + line + tanggal + shift. Jangan dihidupkan kembali.
    if sesi.get("line") == "*" and "-FACTORY-" not in (sesi.get("sesi_id") or ""):
        # Sesi semua-lini lama (sebelum absensi per factory) tidak dihidupkan kembali.
        return None, "tidak_ditemukan"
    if not qr_aktif(sesi):
        return sesi, "kedaluwarsa"
    return sesi, "ok"
