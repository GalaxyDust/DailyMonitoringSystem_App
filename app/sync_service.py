"""Satu jalur sinkronisasi untuk dashboard dan TV.

Sebelum modul ini ada, dashboard dan TV memiliki logika sinkron sendiri:
dashboard memperbarui ``sumber.sinkron_terakhir`` pada mode demo, sedangkan
TV tidak. Akibatnya kedua layar bisa menampilkan waktu/status yang berbeda.

Semua pemanggil (``/api/dashboard/sync`` dan ``/api/sync``) sekarang memakai
fungsi di sini supaya:

* hasil dan bentuk responsnya sama;
* mode demo tetap jujur (data dummy dimuat ulang, bukan membaca Excel);
* kedua layar memakai ``revisi`` yang sama untuk mendeteksi perubahan.
"""
from __future__ import annotations

import hashlib

import dms_core as core


def mode_demo() -> bool:
    # Satu-satunya definisi kanonis ada di dms_core.mode_demo; wrapper ini
    # dipertahankan agar pemanggil lama (server.py) tidak berubah.
    return core.mode_demo()


def _filter_sumber(demo: bool | None = None) -> str:
    """Filter sumber yang boleh dilihat pada mode aktif (tanpa alias tabel)."""
    demo = mode_demo() if demo is None else demo
    return "sumber_id LIKE 'DEMO-%'" if demo else "sumber_id NOT LIKE 'DEMO-%'"


def sumber_plant(con, plant: str) -> list[dict]:
    """Daftar sumber milik plant pada mode aktif, urut per divisi."""
    rows = con.execute(
        f"SELECT * FROM sumber WHERE plant=? AND {_filter_sumber()} ORDER BY divisi",
        (plant,),
    )
    return [dict(r) for r in rows]


def _hitung_baris_demo_hari_ini(con, plant: str, divisi: str, tanggal: str) -> int:
    row = con.execute(
        "SELECT COUNT(*) c FROM manual_kasus "
        "WHERE plant=? AND divisi=? AND tanggal=? AND sumber='demo' AND terhapus=0",
        (plant, divisi, tanggal),
    ).fetchone()
    return int(row["c"] if row else 0)


def sync_plant(con, plant: str, sumber_id: str | None = None) -> dict:
    """Sinkronkan satu plant (atau satu sumber) dan kembalikan ringkasan.

    Pada mode produksi, setiap sumber dibaca ulang dari workbook. Pada mode
    demo, data dummy hari ini dipastikan tersedia lalu waktu sinkron sumber
    demo diperbarui — tidak ada workbook produksi yang disentuh.
    """
    import datetime as dt

    demo = mode_demo()
    sumber = sumber_plant(con, plant)
    if sumber_id:
        sumber = [s for s in sumber if s["sumber_id"] == sumber_id]
        if not sumber:
            raise KeyError(f"sumber tidak ditemukan pada plant ini: {sumber_id}")

    hasil: list[dict] = []
    waktu = core.now()
    hari_ini = dt.date.today().isoformat()

    if demo:
        import demo_data

        # Server demo bisa hidup melewati tengah malam.
        demo_data.pastikan_hari_ini(con)
        for s in sumber:
            baris = _hitung_baris_demo_hari_ini(con, plant, s["divisi"], hari_ini)
            pesan = f"Sinkronisasi dummy · {baris} baris hari ini"
            con.execute(
                "UPDATE sumber SET status='aktif', sinkron_terakhir=?, pesan=?, "
                "baris_terbaca=? WHERE sumber_id=?",
                (waktu, pesan, baris, s["sumber_id"]),
            )
            hasil.append({
                "sumber_id": s["sumber_id"],
                "ok": True,
                "demo": True,
                "baris": baris,
                "tambah": 0,
                "ubah": 0,
                "karantina": 0,
                "pesan": pesan,
            })
        con.commit()
    else:
        for s in sumber:
            r = core.ingest_file(con, s["sumber_id"], force=True)
            hasil.append({
                "sumber_id": s["sumber_id"],
                "ok": r.get("ok") is not False,
                **{k: r[k] for k in ("tambah", "ubah", "karantina", "baris", "pesan")
                   if k in r},
            })

    berhasil = sum(1 for h in hasil if h.get("ok") is not False)
    gagal = len(hasil) - berhasil
    ringkas = {
        "demo": demo,
        "waktu": waktu,
        "jumlah": len(hasil),
        "berhasil": berhasil,
        "gagal": gagal,
        "tambah": sum(int(h.get("tambah") or 0) for h in hasil),
        "ubah": sum(int(h.get("ubah") or 0) for h in hasil),
        "baris": sum(int(h.get("baris") or 0) for h in hasil),
        "karantina": sum(int(h.get("karantina") or 0) for h in hasil),
    }
    ringkas["status"] = "gagal" if gagal and not berhasil else ("sebagian" if gagal else "ok")
    return {"hasil": hasil, "ringkas": ringkas}


def revisi_data(con, plant: str) -> str:
    """Sidik ringan perubahan data yang terlihat oleh dashboard/TV.

    Nilai ini berubah ketika ada sinkronisasi, ingest, kasus manual, absensi,
    konfirmasi sesi, atau audit baru. Klien memakainya untuk menyegarkan
    dirinya, tanpa perlu tahu tabel mana yang berubah.
    """
    demo = mode_demo()
    filter_sumber = _filter_sumber(demo)
    filter_alias = filter_sumber.replace("sumber_id", "s.sumber_id")
    manual = "1=1" if demo else "sumber<>'demo'"
    mode_sesi = "demo" if demo else "produksi"

    row = con.execute(
        f"""
        SELECT
          (SELECT COALESCE(MAX(sinkron_terakhir), '') FROM sumber
             WHERE plant=? AND {filter_sumber}) AS sync_terakhir,
          (SELECT COALESCE(MAX(l.id), 0) FROM ingest_log l
             JOIN sumber s ON s.sumber_id=l.sumber_id
             WHERE s.plant=? AND {filter_alias}) AS ingest_id,
          (SELECT COALESCE(MAX(id), 0) FROM manual_kasus
             WHERE plant=? AND {manual}) AS manual_id,
          (SELECT COALESCE(MAX(diubah_pada), '') FROM manual_kasus
             WHERE plant=? AND {manual}) AS manual_ubah,
          (SELECT COALESCE(MAX(diubah_pada), '') FROM kasus_override
             WHERE plant=?) AS override_ubah,
          (SELECT COALESCE(MAX(dikonfirmasi_pada), '') FROM sesi
             WHERE plant=? AND mode=?) AS sesi_konfirmasi,
          (SELECT COALESCE(MAX(a.diubah_pada), '') FROM absensi a
             JOIN sesi s ON s.sesi_id=a.sesi_id
             WHERE s.plant=? AND s.mode=?) AS absensi_ubah,
          (SELECT COALESCE(MAX(id), 0) FROM audit WHERE plant=?) AS audit_id
        """,
        (plant, plant, plant, plant, plant, plant, mode_sesi, plant, mode_sesi, plant),
    ).fetchone()
    bahan = "|".join(str(v or "") for v in row)
    return hashlib.sha1(bahan.encode("utf-8")).hexdigest()[:12]


STATUS_PENGAWAS = {"hidup": False, "putaran": 0, "terakhir": None, "perubahan": []}


def status_pengawas() -> dict:
    """Status pengawas folder untuk halaman Sinkronisasi dashboard."""
    return {
        "hidup": bool(STATUS_PENGAWAS.get("hidup")),
        "putaran": STATUS_PENGAWAS.get("putaran", 0),
        "terakhir": STATUS_PENGAWAS.get("terakhir"),
        "perubahan": [dict(p) for p in STATUS_PENGAWAS.get("perubahan", [])[:5]],
    }


def status_plant(con, plant: str) -> dict:
    """Status sinkronisasi yang dipakai chip dashboard dan payload TV."""
    rows = sumber_plant(con, plant)
    terakhir = max([s.get("sinkron_terakhir") or "" for s in rows], default="")
    aktif = sum(1 for s in rows if s.get("status") == "aktif")
    return {
        "terakhir": terakhir or "",
        "jumlah_sumber": len(rows),
        "aktif": aktif,
        "gagal": len(rows) - aktif,
        "revisi": revisi_data(con, plant),
    }
