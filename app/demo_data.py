"""Data dummy deterministik untuk dashboard DMS.

Hanya diaktifkan dengan DMS_DEMO=1. Data diberi sumber_id `DEMO-*` dan
sumber `demo`, sehingga mudah dibedakan dari hasil ingest Excel.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import random
import threading

import dms_core as core

PLANT_PROFIL = {
    "Snack": {"she": 2, "quality": 7, "produksi": 19, "delivery": 3, "teknik": 4},
    "EP": {"she": 4, "quality": 6, "produksi": 7, "delivery": 2, "teknik": 3},
    "NP": {"she": 3, "quality": 4, "produksi": 5, "delivery": 2, "teknik": 2},
    "Dairy": {"she": 2, "quality": 5, "produksi": 8, "delivery": 2, "teknik": 3},
}

MASALAH = {
    "she": [
        "Guard mesin belum terpasang", "Near miss di area packing", "APD belum lengkap",
        "Jalur evakuasi terhalang", "Kabel melintang di area kerja",
        "Paparan panas di area mesin", "Paparan radiasi di ruang X-ray",
    ],
    "quality": [
        "Seal kemasan tidak rapat", "Berat produk di bawah standar", "Tanggal kode kurang jelas",
        "Tekstur produk tidak sesuai", "Metal detector perlu verifikasi",
    ],
    "produksi": [
        "Downtime filler karena sensor", "Changeover melebihi standar", "Reject naik di line",
        "Feeder mengalami macet", "Output belum mencapai target",
    ],
    "delivery": [
        "Jadwal kirim bergeser", "Stok belum sesuai rencana", "Keterlambatan kendaraan supplier",
        "Antrean loading melebihi rencana", "Kebutuhan line belum terpenuhi tepat waktu",
    ],
    "teknik": [
        "Pemeriksaan conveyor terlambat", "Pompa utilitas perlu servis", "Sensor mesin tidak stabil",
        "Bocor udara pada pneumatic", "Jadwal preventive maintenance terlewat",
    ],
}
SEBAB = [
    "Belum ada pemeriksaan standar", "Setting mesin bergeser", "Material lot berbeda",
    "Pelumasan belum sesuai jadwal", "Parameter belum distandardisasi",
]
TINDAKAN = [
    "Perbaiki dan verifikasi parameter", "Lakukan pemeriksaan awal shift",
    "Standarkan setting dan sosialisasikan", "Jadwalkan preventive maintenance",
]
PIC = ["Budi", "Sari", "Agus", "Dewi", "Rizal", "Maya"]

# Satu proses Flask melayani banyak thread. Kunci ini mencegah dua request
# pertama setelah tengah malam mengisi dummy hari yang sama dua kali.
_SEED_LOCK = threading.RLock()


def _status(rng: random.Random, close_bias: float = 0.62) -> str:
    n = rng.random()
    if n < close_bias:
        return "CLOSE"
    if n < close_bias + 0.22:
        return "PROGRESS"
    return "OPEN"


REF_PROSES = {
    "Snack": "docs/reference/12. Konsep Penilaian DMS Snack Des 24.xlsx",
    "EP": "docs/reference/12. Konsep Penilaian DMS EP Des 24.xlsx",
    "NP": "docs/reference/12. Konsep Penilaian DMS NP Des 24 (1).xlsx",
}


def _seed_kpi_demo(con) -> None:
    """Isi ringkasan KPI proses contoh dari blok Target/Real workbook.

    Ini hanya melengkapi mode demo agar TV memperlihatkan struktur Yield RM,
    Yield PM, OEE, dan Man Power seperti Excel. Nilainya dibaca dari workbook
    referensi, bukan dikarang; TV tetap memberi banner MODE DEMO.
    """
    for plant, rel in REF_PROSES.items():
        path = os.path.join(core.ROOT, rel)
        if not os.path.exists(path):
            continue
        ada = con.execute(
            "SELECT 1 FROM kpi_proses WHERE plant=? AND divisi='produksi' LIMIT 1",
            (plant,),
        ).fetchone()
        if ada:
            continue
        try:
            items = core.baca_kpi_proses(path, None, "produksi")
        except Exception:
            continue
        for urut, item in enumerate(items):
            con.execute(
                "INSERT OR IGNORE INTO kpi_proses(plant,divisi,label,target,real,"
                "satuan,urutan,sumber_id,diubah_pada) VALUES(?,?,?,?,?,?,?,?,?)",
                (plant, "produksi", item["label"], item["target"], item["real"],
                 item["satuan"], urut, f"DEMO-{plant.upper()}-PRODUKSI", core.now()),
            )
    con.commit()


def pastikan_hari_ini(con) -> int:
    """Lengkapi dummy hari berjalan bila server melewati tengah malam.

    Pemeriksaan ringan ini aman dipanggil pada request demo. Tanggal yang
    barisnya sudah dihapus (soft delete) tetap dianggap sudah di-seed agar
    data yang sengaja dihapus pengguna tidak muncul kembali.
    """
    if os.environ.get("DMS_DEMO", "1") != "1":
        return 0
    _seed_kpi_demo(con)
    with _SEED_LOCK:
        hari_ini = dt.date.today().isoformat()
        dibutuhkan = {
            (plant, divisi)
            for plant, profil in PLANT_PROFIL.items()
            for divisi in profil
        }
        tersedia = {
            (row["plant"], row["divisi"]) for row in con.execute(
                "SELECT DISTINCT plant, divisi FROM manual_kasus "
                "WHERE tanggal=? AND sumber='demo'", (hari_ini,),
            )
        }
        if dibutuhkan <= tersedia:
            return 0
        return seed(con)


def seed(con) -> int:
    """Pastikan data contoh selalu tersedia untuk hari berjalan.

    Seed hanya mengisi tanggal yang belum punya baris dummy. Dengan begitu
    dashboard tidak mendadak kosong setelah pergantian hari, sementara baris
    yang sudah dibuat/diedit pada prototipe tidak diduplikasi.
    """
    if os.environ.get("DMS_DEMO", "1") != "1":
        return 0
    with _SEED_LOCK:
        return _seed_terkunci(con)


def _seed_terkunci(con) -> int:
    today = dt.date.today()
    total = 0
    for plant, profil in PLANT_PROFIL.items():
        for divisi, jumlah_hari_ini in profil.items():
            sid = f"DEMO-{plant.upper()}-{divisi.upper()}"
            con.execute(
                "INSERT INTO sumber(sumber_id,plant,line,divisi,path,sheet,status,"
                "sinkron_terakhir,tambah,ubah,baris_terbaca,pesan,sidik_file) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) "
                "ON CONFLICT(sumber_id) DO UPDATE SET status='aktif',"
                "sinkron_terakhir=excluded.sinkron_terakhir,pesan=excluded.pesan",
                (sid, plant, "*", divisi, "Data dummy", "Demo", "aktif", core.now(),
                 0, 0, 0, "Data dummy — bukan hasil sinkron Excel", "demo"),
            )
            tanggal_ada = {
                row["tanggal"] for row in con.execute(
                    "SELECT DISTINCT tanggal FROM manual_kasus "
                    "WHERE plant=? AND divisi=? AND sumber='demo'",
                    (plant, divisi),
                )
            }
            for mundur in range(44, -1, -1):
                tanggal = today - dt.timedelta(days=mundur)
                if tanggal.isoformat() in tanggal_ada:
                    continue
                rng = random.Random(f"{plant}-{divisi}-{tanggal.isoformat()}")
                if mundur == 0:
                    jumlah = jumlah_hari_ini
                else:
                    jumlah = max(1, round(jumlah_hari_ini * rng.uniform(0.45, 1.15)))
                for i in range(jumlah):
                    status = _status(rng)
                    due = tanggal + dt.timedelta(days=rng.randint(-3, 7))
                    line = f"Line {9 + ((i + mundur) % 2)}"
                    shift = str((i % 3) + 1)
                    masalah = MASALAH[divisi][(i + mundur) % len(MASALAH[divisi])]
                    lbn = f"{divisi.upper()}-{101 + i}"
                    extras = {
                        "kategori": "Machine" if divisi != "she" else "Safety",
                        "prioritas": ["High", "Medium", "Low"][i % 3],
                        "dt_min": str(rng.randint(5, 55)) if divisi == "produksi" else "",
                    }
                    if divisi == "she":
                        extras["category_problem"] = rng.choice(
                            ["Unsafe Action", "Unsafe Condition"]
                        )
                        extras.update(core._klasifikasi_she(
                            f"{masalah} {extras['category_problem']}"
                        ))
                    con.execute(
                        "INSERT INTO manual_kasus(plant,line,divisi,tanggal,shift,lbn,masalah,"
                        "sebab,tindakan,pic,due,status,progress,extras,sumber,dibuat_oleh,"
                        "diubah_pada,terhapus) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)",
                        (
                            plant, line, divisi, tanggal.isoformat(), shift, lbn, masalah,
                            SEBAB[(i + mundur) % len(SEBAB)],
                            TINDAKAN[(i + 1) % len(TINDAKAN)],
                            PIC[(i + mundur) % len(PIC)], due.isoformat(), status,
                            "Menunggu verifikasi" if status == "PROGRESS" else "",
                            json.dumps(extras), "demo", "Data dummy", core.now(),
                        ),
                    )
                    total += 1
            con.execute(
                "UPDATE sumber SET baris_terbaca=? WHERE sumber_id=?",
                (con.execute(
                    "SELECT COUNT(*) c FROM manual_kasus WHERE plant=? AND divisi=? AND sumber='demo'",
                    (plant, divisi),
                ).fetchone()["c"], sid),
            )
    con.commit()
    return total
