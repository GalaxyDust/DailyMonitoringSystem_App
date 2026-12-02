/**
 * DEMO STATE — BUKAN DATA PRODUKSI.
 *
 * Cuplikan nyata `GET /api/state?plant=Snack&demo=1` (tanggal 2023-10-27,
 * terpadat), dipangkas (baris kasus dibatasi 2 per divisi, token QR dibatalkan).
 *
 * Hanya dipakai sebagai:
 * 1. Tampilan langsung sebelum respons pertama tiba, dan
 * 2. Cadangan saat server tidak terjangkau (pita "MODE CONTOH" tampil).
 *
 * Saat server hidup, isi digantikan respons live — jangan edit angka di sini
 * untuk "memperbaiki" tampilan; perbaiki sumbernya.
 */
export default {
  "absensi": {
    "dikonfirmasi": false,
    "hitung": {
      "alpa": 0,
      "belum pasti": 0,
      "dinas luar": 0,
      "hadir": 28,
      "izin": 0,
      "sakit": 0,
      "terlambat": 0
    },
    "nama": [
      {
        "nama": "Dhani",
        "status": "hadir"
      },
      {
        "nama": "Rani",
        "status": "hadir"
      },
      {
        "nama": "Sigit",
        "status": "hadir"
      },
      {
        "nama": "Asep",
        "status": "hadir"
      },
      {
        "nama": "Yanti",
        "status": "hadir"
      },
      {
        "nama": "Budi",
        "status": "hadir"
      },
      {
        "nama": "Wawan",
        "status": "hadir"
      },
      {
        "nama": "Rina",
        "status": "hadir"
      },
      {
        "nama": "Joko",
        "status": "hadir"
      },
      {
        "nama": "Sari",
        "status": "hadir"
      },
      {
        "nama": "Agus",
        "status": "hadir"
      },
      {
        "nama": "Dewi",
        "status": "hadir"
      },
      {
        "nama": "Bagas",
        "status": "hadir"
      },
      {
        "nama": "Nita",
        "status": "hadir"
      },
      {
        "nama": "Fajar",
        "status": "hadir"
      },
      {
        "nama": "Putri",
        "status": "hadir"
      },
      {
        "nama": "Rizal",
        "status": "hadir"
      },
      {
        "nama": "Maya",
        "status": "hadir"
      },
      {
        "nama": "Hendra",
        "status": "hadir"
      },
      {
        "nama": "Lilis",
        "status": "hadir"
      },
      {
        "nama": "Yoga",
        "status": "hadir"
      },
      {
        "nama": "Tari",
        "status": "hadir"
      },
      {
        "nama": "Bayu",
        "status": "hadir"
      },
      {
        "nama": "Nisa",
        "status": "hadir"
      },
      {
        "nama": "Iwan",
        "status": "hadir"
      },
      {
        "nama": "Ratna",
        "status": "hadir"
      },
      {
        "nama": "Doni",
        "status": "hadir"
      },
      {
        "nama": "Wulan",
        "status": "hadir"
      }
    ],
    "total": 28
  },
  "demo": true,
  "durasi": {
    "absensi": 30,
    "delivery": 20,
    "produksi": 30,
    "quality": 25,
    "ringkasan": 20,
    "she": 25,
    "teknik": 20
  },
  "halaman": [
    {
      "baris": [
        {
          "baris_excel": 90,
          "flag": "",
          "kunci": "7523286d52830d91fe95c7293a548b7b666958eb",
          "sel": [
            "27 Okt",
            "All",
            "-",
            "Opr packing",
            "Safety",
            "Tutup mesin mahameru sebagian ngebuka ujungnya tajam",
            "—",
            "Correction",
            "-",
            "—",
            "1132",
            "CLOSE"
          ],
          "status": "CLOSE",
          "sumber_id": "SN-SHE"
        },
        {
          "baris_excel": 91,
          "flag": "",
          "kunci": "2f2283c24073c8c2fbca9d3b672a0518a3c199af",
          "sel": [
            "27 Okt",
            "All",
            "-",
            "Opr packing",
            "Safety",
            "Sepatu sobek msh sipake",
            "—",
            "Correction",
            "-",
            "—",
            "1132",
            "CLOSE"
          ],
          "status": "CLOSE",
          "sumber_id": "SN-SHE"
        }
      ],
      "berkas": [
        {
          "id": "SN-SHE",
          "path": "12. Konsep Penilaian DMS Snack Des 24.xlsx",
          "pesan": "header baris 17 · 32 baris dikarantina",
          "sheet": "Resume SHE",
          "sinkron": "2026-12-02 01:36:50",
          "status": "aktif"
        },
        {
          "id": "EP-SHE",
          "path": "12. Konsep Penilaian DMS EP Des 24.xlsx",
          "pesan": "header baris 17 · 0 baris dikarantina",
          "sheet": "Resume SHE",
          "sinkron": "2026-12-02 01:37:01",
          "status": "aktif"
        },
        {
          "id": "NP-SHE",
          "path": "12. Konsep Penilaian DMS NP Des 24 (1).xlsx",
          "pesan": "header baris 17 · 0 baris dikarantina",
          "sheet": "Resume SHE",
          "sinkron": "2026-12-02 01:37:12",
          "status": "aktif"
        }
      ],
      "durasi": 25,
      "jumlah": 2,
      "key": "she",
      "kolom": [
        {
          "bobot": 5,
          "nama": "Tgl"
        },
        {
          "bobot": 4,
          "nama": "Shift"
        },
        {
          "bobot": 8,
          "nama": "LBN"
        },
        {
          "bobot": 8,
          "nama": "Area"
        },
        {
          "bobot": 9,
          "nama": "Kat. Safety"
        },
        {
          "bobot": 19,
          "nama": "Problem Statement"
        },
        {
          "bobot": 13,
          "nama": "RootCause"
        },
        {
          "bobot": 13,
          "nama": "Action Plan"
        },
        {
          "bobot": 6,
          "nama": "PIC"
        },
        {
          "bobot": 5,
          "nama": "Due"
        },
        {
          "bobot": 4,
          "nama": "Umur"
        },
        {
          "bobot": 6,
          "nama": "Status"
        }
      ],
      "kpi": [
        {
          "item": "Kasus tercatat",
          "target": "—",
          "vals": [
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "2"
            },
            {
              "st": 0,
              "v": "2"
            },
            {
              "st": 0,
              "v": "8"
            }
          ]
        },
        {
          "item": "Open",
          "target": "0",
          "vals": [
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            }
          ]
        },
        {
          "item": "Close",
          "target": "—",
          "vals": [
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "2"
            },
            {
              "st": 0,
              "v": "2"
            },
            {
              "st": 0,
              "v": "8"
            }
          ]
        },
        {
          "item": "PICA completion rate",
          "target": "0,80",
          "vals": [
            {
              "st": 3,
              "v": "—"
            },
            {
              "st": 3,
              "v": "—"
            },
            {
              "st": 3,
              "v": "—"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            }
          ]
        },
        {
          "item": "Lewat tenggat",
          "target": "0",
          "vals": [
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            }
          ]
        }
      ],
      "nama": "SHE / SAFETY",
      "pesan": "",
      "sinkron_terakhir": "2026-12-02 01:37:12",
      "status": "tersinkron",
      "terdaftar": true,
      "warna": "#B02F2F"
    },
    {
      "baris": [
        {
          "baris_excel": 153,
          "flag": "",
          "kunci": "bdccbd98a56e634fb4968351b69b60e2ae963566",
          "sel": [
            "27 Okt",
            "1",
            "Pilus L1",
            "Machine",
            "High",
            "MHM30, LSTR",
            "—",
            "profil longseal miring",
            "Correction",
            "Teknik",
            "26 Okt",
            "CLOSE"
          ],
          "status": "CLOSE",
          "sumber_id": "SN-QC"
        },
        {
          "baris_excel": 154,
          "flag": "",
          "kunci": "bc8f75efce33173154b181d8c6d9658c561c90e6",
          "sel": [
            "27 Okt",
            "1",
            "Pilus L1",
            "Machine",
            "High",
            "MHM21, pareto over kegembungan tertinggi 24,54% dgn rata2 kegembungan 2,18 cm",
            "—",
            "busa miring",
            "Correction",
            "Produksi",
            "26 Okt",
            "CLOSE"
          ],
          "status": "CLOSE",
          "sumber_id": "SN-QC"
        }
      ],
      "berkas": [
        {
          "id": "SN-QC",
          "path": "12. Konsep Penilaian DMS Snack Des 24.xlsx",
          "pesan": "header baris 19 · 0 baris dikarantina",
          "sheet": "Resume QC",
          "sinkron": "2026-12-02 01:36:59",
          "status": "aktif"
        },
        {
          "id": "EP-QC",
          "path": "12. Konsep Penilaian DMS EP Des 24.xlsx",
          "pesan": "header baris 19 · 0 baris dikarantina",
          "sheet": "Resume QC",
          "sinkron": "2026-12-02 01:37:09",
          "status": "aktif"
        },
        {
          "id": "NP-QC",
          "path": "12. Konsep Penilaian DMS NP Des 24 (1).xlsx",
          "pesan": "header baris 19 · 0 baris dikarantina",
          "sheet": "Resume QC",
          "sinkron": "2026-12-02 01:37:26",
          "status": "aktif"
        }
      ],
      "durasi": 25,
      "jumlah": 7,
      "key": "quality",
      "kolom": [
        {
          "bobot": 5,
          "nama": "Tanggal"
        },
        {
          "bobot": 4,
          "nama": "Shift"
        },
        {
          "bobot": 8,
          "nama": "LBN"
        },
        {
          "bobot": 8,
          "nama": "Category"
        },
        {
          "bobot": 6,
          "nama": "Prioritas"
        },
        {
          "bobot": 17,
          "nama": "Problem"
        },
        {
          "bobot": 13,
          "nama": "Validasi QCP"
        },
        {
          "bobot": 12,
          "nama": "Root Cause"
        },
        {
          "bobot": 12,
          "nama": "Action Plan"
        },
        {
          "bobot": 6,
          "nama": "PIC"
        },
        {
          "bobot": 5,
          "nama": "Due"
        },
        {
          "bobot": 6,
          "nama": "Status"
        }
      ],
      "kpi": [
        {
          "item": "Kasus tercatat",
          "target": "—",
          "vals": [
            {
              "st": 0,
              "v": "2"
            },
            {
              "st": 0,
              "v": "3"
            },
            {
              "st": 0,
              "v": "2"
            },
            {
              "st": 0,
              "v": "7"
            },
            {
              "st": 0,
              "v": "18"
            },
            {
              "st": 0,
              "v": "54"
            }
          ]
        },
        {
          "item": "Open",
          "target": "0",
          "vals": [
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            }
          ]
        },
        {
          "item": "Close",
          "target": "—",
          "vals": [
            {
              "st": 0,
              "v": "2"
            },
            {
              "st": 0,
              "v": "3"
            },
            {
              "st": 0,
              "v": "2"
            },
            {
              "st": 0,
              "v": "7"
            },
            {
              "st": 0,
              "v": "18"
            },
            {
              "st": 0,
              "v": "54"
            }
          ]
        },
        {
          "item": "PICA completion rate",
          "target": "0,80",
          "vals": [
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            }
          ]
        },
        {
          "item": "Lewat tenggat",
          "target": "0",
          "vals": [
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            }
          ]
        }
      ],
      "nama": "QUALITY",
      "pesan": "",
      "sinkron_terakhir": "2026-12-02 01:37:26",
      "status": "tersinkron",
      "terdaftar": true,
      "warna": "#D7B32A"
    },
    {
      "baris": [
        {
          "baris_excel": 403,
          "flag": "",
          "kunci": "04bafafee7cc15be0d7f75eca136fd198cb0fac9",
          "sel": [
            "27 Okt",
            "1",
            "Pilus L1",
            "Machine",
            "High",
            "MHM 03, BCAT",
            "26",
            "tekanan endseal miring",
            "Correction",
            "Teknik",
            "26 Okt",
            "CLOSE",
            "Occurrence"
          ],
          "status": "CLOSE",
          "sumber_id": "SN-PROD"
        },
        {
          "baris_excel": 404,
          "flag": "",
          "kunci": "fe9f79790db7de567e939a07c558e18149767fbc",
          "sel": [
            "27 Okt",
            "1",
            "Pilus L1",
            "Machine",
            "High",
            "MHM07, kemasan kempes",
            "148",
            "busa tidak layak",
            "Correction",
            "Teknik",
            "26 Okt",
            "CLOSE",
            "Occurrence"
          ],
          "status": "CLOSE",
          "sumber_id": "SN-PROD"
        }
      ],
      "berkas": [
        {
          "id": "SN-PROD",
          "path": "12. Konsep Penilaian DMS Snack Des 24.xlsx",
          "pesan": "header baris 24 · 12 baris dikarantina",
          "sheet": "Resume Prod",
          "sinkron": "2026-12-02 01:37:00",
          "status": "aktif"
        },
        {
          "id": "EP-PROD",
          "path": "12. Konsep Penilaian DMS EP Des 24.xlsx",
          "pesan": "header baris 24 · 5 baris dikarantina",
          "sheet": "Resume Prod",
          "sinkron": "2026-12-02 01:37:12",
          "status": "aktif"
        },
        {
          "id": "NP-PROD",
          "path": "12. Konsep Penilaian DMS NP Des 24 (1).xlsx",
          "pesan": "header baris 25 · 12 baris dikarantina",
          "sheet": "Resume Prod",
          "sinkron": "2026-12-02 01:37:27",
          "status": "aktif"
        }
      ],
      "durasi": 30,
      "jumlah": 19,
      "key": "produksi",
      "kolom": [
        {
          "bobot": 5,
          "nama": "Date"
        },
        {
          "bobot": 4,
          "nama": "Shift"
        },
        {
          "bobot": 8,
          "nama": "LBN"
        },
        {
          "bobot": 8,
          "nama": "Category"
        },
        {
          "bobot": 6,
          "nama": "Prioritas"
        },
        {
          "bobot": 17,
          "nama": "Problem"
        },
        {
          "bobot": 6,
          "nama": "DT (min)"
        },
        {
          "bobot": 12,
          "nama": "RootCause"
        },
        {
          "bobot": 13,
          "nama": "Corrective / Preventive"
        },
        {
          "bobot": 6,
          "nama": "PIC"
        },
        {
          "bobot": 5,
          "nama": "Due"
        },
        {
          "bobot": 6,
          "nama": "Status"
        },
        {
          "bobot": 4,
          "nama": "O / R"
        }
      ],
      "kpi": [
        {
          "item": "Kasus tercatat",
          "target": "—",
          "vals": [
            {
              "st": 0,
              "v": "7"
            },
            {
              "st": 0,
              "v": "5"
            },
            {
              "st": 0,
              "v": "7"
            },
            {
              "st": 0,
              "v": "19"
            },
            {
              "st": 0,
              "v": "45"
            },
            {
              "st": 0,
              "v": "160"
            }
          ]
        },
        {
          "item": "Downtime (min)",
          "target": "0",
          "vals": [
            {
              "st": 2,
              "v": "547"
            },
            {
              "st": 2,
              "v": "170"
            },
            {
              "st": 2,
              "v": "455"
            },
            {
              "st": 2,
              "v": "1172"
            },
            {
              "st": 2,
              "v": "2706"
            },
            {
              "st": 2,
              "v": "8128"
            }
          ]
        },
        {
          "item": "Open",
          "target": "0",
          "vals": [
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 1,
              "v": "1"
            }
          ]
        },
        {
          "item": "Close",
          "target": "—",
          "vals": [
            {
              "st": 0,
              "v": "7"
            },
            {
              "st": 0,
              "v": "5"
            },
            {
              "st": 0,
              "v": "7"
            },
            {
              "st": 0,
              "v": "19"
            },
            {
              "st": 0,
              "v": "45"
            },
            {
              "st": 0,
              "v": "159"
            }
          ]
        },
        {
          "item": "PICA completion rate",
          "target": "0,80",
          "vals": [
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "1,00"
            },
            {
              "st": 0,
              "v": "0,99"
            }
          ]
        },
        {
          "item": "Lewat tenggat",
          "target": "0",
          "vals": [
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            },
            {
              "st": 0,
              "v": "0"
            }
          ]
        }
      ],
      "nama": "PRODUKSI / PRODUCTIVITY",
      "pesan": "",
      "sinkron_terakhir": "2026-12-02 01:37:27",
      "status": "tersinkron",
      "terdaftar": true,
      "warna": "#A62E2E"
    },
    {
      "baris": [],
      "berkas": [],
      "durasi": 20,
      "jumlah": 0,
      "key": "delivery",
      "kolom": [
        {
          "bobot": 6,
          "nama": "Tgl"
        },
        {
          "bobot": 5,
          "nama": "Shift"
        },
        {
          "bobot": 10,
          "nama": "PO"
        },
        {
          "bobot": 24,
          "nama": "Plan vs Real"
        },
        {
          "bobot": 18,
          "nama": "Sebab"
        },
        {
          "bobot": 18,
          "nama": "Tindakan"
        },
        {
          "bobot": 8,
          "nama": "PIC"
        },
        {
          "bobot": 8,
          "nama": "Status"
        }
      ],
      "kpi": [],
      "nama": "DELIVERY",
      "pesan": "Berkas Excel divisi ini belum didaftarkan (R-86)",
      "sinkron_terakhir": "",
      "status": "menunggu_berkas",
      "terdaftar": false,
      "warna": "#2E7D46"
    },
    {
      "baris": [],
      "berkas": [],
      "durasi": 20,
      "jumlah": 0,
      "key": "teknik",
      "kolom": [
        {
          "bobot": 6,
          "nama": "Tgl"
        },
        {
          "bobot": 5,
          "nama": "Shift"
        },
        {
          "bobot": 10,
          "nama": "Mesin"
        },
        {
          "bobot": 24,
          "nama": "Temuan / Work Order"
        },
        {
          "bobot": 18,
          "nama": "Sebab"
        },
        {
          "bobot": 18,
          "nama": "Tindakan"
        },
        {
          "bobot": 8,
          "nama": "PIC"
        },
        {
          "bobot": 8,
          "nama": "Status"
        }
      ],
      "kpi": [],
      "nama": "TECHNIC PERFORM",
      "pesan": "Berkas Excel divisi ini belum didaftarkan (R-86)",
      "sinkron_terakhir": "",
      "status": "menunggu_berkas",
      "terdaftar": false,
      "warna": "#2A5CA0"
    }
  ],
  "hari_ini": "2026-12-02",
  "jam": "01.37",
  "label_line": "Semua line",
  "line": "*",
  "pengawas": {
    "hidup": true,
    "perubahan": [],
    "putaran": 3,
    "terakhir": null
  },
  "plant": "Snack",
  "ringkasan": [
    {
      "completion": "1,00",
      "jumlah": 2,
      "key": "she",
      "lewat": "0",
      "nama": "SHE / SAFETY",
      "open": "0",
      "status": "tersinkron",
      "warna": "#B02F2F"
    },
    {
      "completion": "1,00",
      "jumlah": 7,
      "key": "quality",
      "lewat": "0",
      "nama": "QUALITY",
      "open": "0",
      "status": "tersinkron",
      "warna": "#D7B32A"
    },
    {
      "completion": "1,00",
      "jumlah": 19,
      "key": "produksi",
      "lewat": "0",
      "nama": "PRODUKSI / PRODUCTIVITY",
      "open": "0",
      "status": "tersinkron",
      "warna": "#A62E2E"
    },
    {
      "completion": "—",
      "jumlah": 0,
      "key": "delivery",
      "lewat": "—",
      "nama": "DELIVERY",
      "open": "—",
      "status": "menunggu_berkas",
      "warna": "#2E7D46"
    },
    {
      "completion": "—",
      "jumlah": 0,
      "key": "teknik",
      "lewat": "—",
      "nama": "TECHNIC PERFORM",
      "open": "—",
      "status": "menunggu_berkas",
      "warna": "#2A5CA0"
    }
  ],
  "sesi": {
    "dibuka_pada": "2026-12-02 01:36:45",
    "dikonfirmasi_pada": null,
    "line": "*",
    "plant": "Snack",
    "sesi_id": "Snack-*-2026-12-02-1",
    "shift": "1",
    "status": "DIBUKA",
    "tanggal": "2026-12-02",
    "token": null
  },
  "tanggal": "2023-10-27",
  "tanggal_tersedia": [
    "2026-10-21",
    "2026-10-20",
    "2026-10-19",
    "2026-10-16",
    "2026-10-15",
    "2026-10-14",
    "2026-10-13",
    "2026-10-12",
    "2026-10-08",
    "2026-10-07",
    "2026-10-05",
    "2026-09-24",
    "2026-09-23",
    "2026-09-22",
    "2026-09-21",
    "2026-09-18",
    "2026-09-11",
    "2026-09-10",
    "2026-09-09",
    "2026-09-08",
    "2026-08-24",
    "2026-08-19",
    "2026-08-18",
    "2026-08-14",
    "2026-08-13",
    "2026-08-12",
    "2026-08-11",
    "2026-08-10",
    "2026-08-07",
    "2026-08-06"
  ]
}
