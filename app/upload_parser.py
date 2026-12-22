"""Parser berkas upload manual (xlsx/csv) untuk halaman Upload.

Dipisah dari dashboard_api.py pada Tahap 7 — murni parsing, tanpa akses
database dan tanpa pengetahuan endpoint. Kontrak: terima objek berkas
Flask (``.filename`` + ``.read()``) dan divisi, kembalikan
``(rows, errors)``; masalah berkas dilempar sebagai ``ValueError`` dengan
pesan bahasa Indonesia untuk ditampilkan apa adanya di UI.
"""

from __future__ import annotations

import csv
import io

import dms_core as core

try:
    from openpyxl import load_workbook
except ImportError:  # pragma: no cover
    load_workbook = None


def parse_upload(file, divisi):
    nama = file.filename or ""
    ext = nama.rsplit(".", 1)[-1].lower() if "." in nama else ""
    if ext not in ("xlsx", "csv"):
        raise ValueError("Hanya file .xlsx atau .csv")

    def cari_header(baris):
        for i, row in enumerate(baris[:60]):
            cmap = core.map_columns(row)
            if all(k in cmap for k in ("tanggal", "line", "masalah")):
                return i, cmap
        return None, None

    records, cmap, baris_header = [], None, 0
    if ext == "csv":
        mentah = file.read()
        try:
            teks = mentah.decode("utf-8-sig")
        except UnicodeDecodeError:
            # Excel Indonesia sering mengekspor CSV ANSI/cp1252.
            teks = mentah.decode("cp1252", errors="replace")
        # Excel Indonesia sering mengekspor CSV dengan titik koma, dan file
        # bisa punya baris judul di atas header. Coba dialek tebakan lalu
        # semua delimiter kandidat; yang dipakai adalah parse yang header
        # wajibnya benar-benar ditemukan.
        calon = []
        try:
            dialek = csv.Sniffer().sniff(teks[:4096], delimiters=",;\t|")
            calon.append(list(csv.reader(io.StringIO(teks), dialek)))
        except csv.Error:
            pass
        for d in (",", ";", "\t", "|"):
            calon.append(list(csv.reader(io.StringIO(teks), delimiter=d)))
        for ujian0 in calon:
            ujian = [r for r in ujian0 if any(core.norm_text(c) for c in r)]
            if not ujian:
                continue
            if not records:
                records = ujian
            idx, cm = cari_header(ujian)
            if idx is not None:
                records, baris_header, cmap = ujian, idx, cm
                break
        if not records:
            raise ValueError("File kosong")
        if cmap is None:
            baris_header, cmap = cari_header(records)
    else:
        if load_workbook is None:
            raise ValueError("openpyxl belum terpasang")
        wb = load_workbook(io.BytesIO(file.read()), read_only=True, data_only=True)
        try:
            for ws in wb.worksheets:
                ujian = [list(r) for r in ws.iter_rows(values_only=True)]
                ujian = [r for r in ujian if any(core.norm_text(c) for c in r)]
                idx, cm = cari_header(ujian)
                if idx is not None:
                    records, baris_header, cmap = ujian, idx, cm
                    break
        finally:
            wb.close()
    if cmap is None:
        raise ValueError("Header wajib memuat kolom tanggal, line, dan problem/masalah")
    rows, errors = [], []

    def g(row, key):
        i = cmap.get(key)
        return row[i] if i is not None and i < len(row) else None

    for idx, row in enumerate(records[baris_header + 1:], baris_header + 2):
        tanggal = core.parse_date(g(row, "tanggal"))
        masalah = core.norm_text(g(row, "masalah"))
        if not tanggal or not masalah:
            errors.append({"baris": idx, "alasan": "Tanggal atau problem tidak terbaca"})
            continue
        shift = core.norm_shift(g(row, "shift"))
        if shift not in {"1", "2", "3"}:
            errors.append({"baris": idx, "alasan": "Shift harus 1, 2, atau 3"})
            continue
        due_mentah = core.norm_text(g(row, "due"))
        due = core.parse_date(due_mentah) if due_mentah else ""
        if due_mentah and not due:
            errors.append({"baris": idx, "alasan": "Due date tidak terbaca"})
            continue
        rows.append({
            "baris": idx,
            "tanggal": tanggal, "masalah": masalah,
            "line": core.norm_line(g(row, "line")), "shift": shift,
            "lbn": core.norm_text(g(row, "lbn")) or "-",
            "sebab": core.norm_text(g(row, "sebab")), "tindakan": core.norm_text(g(row, "tindakan")),
            "pic": core.norm_text(g(row, "pic")) or "-",
            "due": due,
            "status": core.norm_status(g(row, "status")),
            "progress": core.norm_text(g(row, "progress")),
        })
    return rows, errors
