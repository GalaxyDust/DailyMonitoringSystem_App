import { useMemo, useState } from 'react'
import {
  LANGKAH,
  NAMA_AWAL,
  PAPAN_ABSEN,
  SESI,
  SIKLUS,
  STATUS_ABSEN,
  URUTAN_RINGKASAN,
} from '../data/tampilanAbsensi'

/**
 * Halaman Absensi — `/absensi`. FRONTEND_STRUCTURE.md §4.7.
 *
 * Dua kolom:
 *   kiri  : ringkasan hadir (angka besar + detail + progress) + grid chip nama
 *   kanan : kartu Gerbang Absensi Dulu + kartu "Kenapa tidak ada tombol upload?"
 *
 * FASE TAMPILAN (Opsi A): chip bisa diklik dan berubah warna di LAYAR SAJA.
 * Belum ada POST /api/absensi maupun /api/konfirmasi — jadi status tidak
 * tersimpan. Hal ini dinyatakan terang-terangan di pita "MODE TAMPILAN"
 * supaya tidak ada yang mengira absensi sudah tercatat.
 *
 * Aturan yang dipegang:
 * - Status Awal Hadir: semua nama mulai `hadir`, lapangan hanya menandai
 *   yang tidak hadir (ALUR §7.2).
 * - Siklus klik: hadir → sakit → izin → alpa → terlambat → belum pasti → …
 * - Setelah dikonfirmasi, chip terkunci (Absensi Dulu).
 * - Tidak ada tombol upload di mana pun (Nol Langkah Tambahan §4.7).
 */
export default function Absensi() {
  // Status per nama — hanya di memori, hilang saat halaman dimuat ulang.
  const [daftar, setDaftar] = useState(NAMA_AWAL)
  const [dikonfirmasi, setDikonfirmasi] = useState(SESI.dikonfirmasi)
  const [jejak, setJejak] = useState([])

  // Ringkasan dihitung dari daftar, bukan angka hardcode — supaya klik chip
  // langsung terlihat akibatnya.
  const hitung = useMemo(() => {
    const h = {}
    for (const n of daftar) h[n.status] = (h[n.status] ?? 0) + 1
    return h
  }, [daftar])

  const total = daftar.length
  const hadir = hitung.hadir ?? 0
  const persen = total ? Math.round((hadir / total) * 100) : 0

  /** Klik chip = maju satu langkah di SIKLUS. Terkunci setelah konfirmasi. */
  function putarStatus(nama) {
    if (dikonfirmasi) return

    setDaftar((lama) =>
      lama.map((n) => {
        if (n.nama !== nama) return n
        const i = SIKLUS.indexOf(n.status)
        const berikut = SIKLUS[(i + 1) % SIKLUS.length]
        setJejak((j) => [{ nama, dari: n.status, ke: berikut, jam: jamSekarang() }, ...j].slice(0, 5))
        return { ...n, status: berikut }
      }),
    )
  }

  /** Konfirmasi: sisa `belum pasti` otomatis jadi `hadir` (ALUR §7.2). */
  function konfirmasi() {
    setDaftar((lama) => lama.map((n) => (n.status === 'belum pasti' ? { ...n, status: 'hadir' } : n)))
    setDikonfirmasi(true)
    setJejak([])
  }

  return (
    <div className="ab">
      {/* ── Kepala ── */}
      <header className="ab-head">
        <div className="ab-brand">
          <img src="/logo-192.png" alt="" width="30" height="30" />
          <span>
            <b>DMS · {PAPAN_ABSEN.plant}</b>
            <small>
              {PAPAN_ABSEN.line} · {PAPAN_ABSEN.tanggal} · Shift {PAPAN_ABSEN.shift}
            </small>
          </span>
        </div>

        <div className="ab-head-meta">
          <span className={`pill ${dikonfirmasi ? 'ok' : 'warn'}`}>
            <span className="dot" aria-hidden="true" />
            {dikonfirmasi ? 'DIKONFIRMASI' : 'DIBUKA'}
          </span>
          <a className="ab-kembali" href="#/">
            ← Beranda TV
          </a>
        </div>
      </header>

      {/* Pita kejujuran: absensi belum tersimpan */}
      <p className="banner demo" role="status">
        <b>MODE TAMPILAN</b> — ketukan chip hanya berubah di layar ini dan{' '}
        <b>belum tersimpan ke server</b>. Penyimpanan menyusul saat API disambungkan.
      </p>

      <div className="abs-wrap">
        {/* ══════ Kiri: ringkasan + chip ══════ */}
        <section className="abs-left">
          <div className="abs-sum">
            <p className="abs-big">
              {hadir}
              <small> / {total}</small>
            </p>
            <p className="abs-lbl">hadir dari {total} orang</p>

            <p className="abs-det">
              {URUTAN_RINGKASAN.map((r, i) => (
                <span key={r.kunci} className={hitung[r.kunci] ? '' : 'nol'}>
                  {/* Pemisah teks supaya pembaca layar tidak membaca "hadir0 sakit" */}
                  {i > 0 && ' · '}
                  <b>{hitung[r.kunci] ?? 0}</b> {r.label}
                </span>
              ))}
            </p>

            <div
              className="progress abs-bar"
              role="img"
              aria-label={`Kehadiran ${persen}%`}
            >
              <div style={{ width: `${persen}%` }} />
            </div>

            <p className="abs-note">
              Status awal semua orang <b>hadir</b>. Tandai hanya yang tidak hadir —
              cukup ketuk namanya.
            </p>
          </div>

          <div className="abs-grid-wrap">
            <div className="abs-grid-head">
              <h2>Daftar nama</h2>
              <p>
                {dikonfirmasi
                  ? 'Terkunci — kehadiran sudah dikonfirmasi'
                  : 'Ketuk nama untuk mengganti status'}
              </p>
            </div>

            <ul className="abs-grid" aria-label="Daftar nama absensi">
              {daftar.map((n) => {
                const s = STATUS_ABSEN[n.status] ?? STATUS_ABSEN.hadir
                return (
                  <li key={n.nama}>
                    <button
                      type="button"
                      className={`chip ${s.kelas}`.trim()}
                      onClick={() => putarStatus(n.nama)}
                      disabled={dikonfirmasi}
                      aria-label={`${n.nama}: ${s.label}${dikonfirmasi ? ' (terkunci)' : ' — ketuk untuk mengganti'}`}
                    >
                      <i className="chip-av" aria-hidden="true">
                        {n.nama.slice(0, 2).toUpperCase()}
                      </i>
                      <span className="chip-nama">{n.nama}</span>
                      <span className="chip-st">{s.label}</span>
                    </button>
                  </li>
                )
              })}
            </ul>

            <ul className="abs-legend legend">
              <li>
                <i className="kt-hadir" aria-hidden="true" /> Hadir
              </li>
              <li>
                <i className="kt-sakit" aria-hidden="true" /> Sakit
              </li>
              <li>
                <i className="kt-izin" aria-hidden="true" /> Izin / alpa / terlambat
              </li>
              <li>
                <i className="kt-belum" aria-hidden="true" /> Belum pasti
              </li>
            </ul>

            {jejak.length > 0 && !dikonfirmasi && (
              <div className="abs-jejak" aria-live="polite">
                <b>Ketukan terakhir (layar saja):</b>{' '}
                {jejak.map((j, i) => (
                  <span key={`${j.nama}-${i}`}>
                    {i > 0 && ' · '}
                    {j.nama} → {STATUS_ABSEN[j.ke].label.toLowerCase()} ({j.jam})
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ══════ Kanan: gerbang + penjelasan ══════ */}
        <aside className="abs-right">
          <section className="confirm-box">
            <p className="ab-kicker">SATU PINTU · GERBANG SESI</p>
            <h2>Absensi Dulu</h2>
            <p className="ab-gerbang-teks">
              Rotasi divisi terkunci sampai kehadiran dikonfirmasi. Setelah
              dikonfirmasi, sisa <b>belum pasti</b> otomatis menjadi <b>hadir</b>.
            </p>

            <div className="abs-steps">
              {LANGKAH.map((l) => {
                const k = dikonfirmasi ? l.sesudah : l.sebelum
                return (
                  <div className={`abs-step ${k.kelas}`.trim()} key={l.no}>
                    <span className="step-num">{l.no}</span>
                    <span className="abs-step-teks">
                      <b>{l.judul}</b>
                      <small>{l.teks}</small>
                    </span>
                    <span className={`pill-sm ${k.kelas === 'on' ? 'ok' : 'warn'}`}>{k.tag}</span>
                  </div>
                )
              })}
            </div>

            <button
              type="button"
              className={`btn ${dikonfirmasi ? 'btn-outline' : 'btn-primary'} ab-go`}
              onClick={konfirmasi}
              disabled={dikonfirmasi}
            >
              {dikonfirmasi ? 'KEHADIRAN TERKONFIRMASI' : 'KONFIRMASI KEHADIRAN'}
            </button>

            <p className="ab-note">
              Tombol ini belum mengirim apa pun ke server. Supervisor/DH dapat
              membuka ulang sesi dengan alasan tercatat saat API aktif.
            </p>
          </section>

          <section className="confirm-box ab-info">
            <h2>Kenapa tidak ada tombol upload?</h2>
            <p>
              Petugas tetap mengisi Excel seperti biasa — buka berkas, isi, lalu{' '}
              <b>Ctrl+S</b>. Aplikasi <b>membaca</b> berkas itu otomatis dan tidak
              pernah menulisnya.
            </p>
            <p>
              Tidak ada unggah, ekspor, atau form isian baru. TV menyusul dalam
              10–60 detik setelah berkas tersimpan.
            </p>
            <p className="ab-info-kaki">
              Nol Langkah Tambahan · Sinkron Excel Otomatis
            </p>
          </section>

          <section className="confirm-box ab-sesi">
            <h2>Sesi aktif</h2>
            <dl className="ab-sesi-kv">
              <div>
                <dt>Tanggal</dt>
                <dd>{PAPAN_ABSEN.tanggal}</dd>
              </div>
              <div>
                <dt>Shift</dt>
                <dd>{SESI.shift}</dd>
              </div>
              <div>
                <dt>Dibuka</dt>
                <dd>{SESI.dibukaPada}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{dikonfirmasi ? 'DIKONFIRMASI' : 'DIBUKA'}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <footer className="ab-foot">
        Absensi tidak dipakai menilai orang · setiap ketukan tercatat saat API aktif
      </footer>
    </div>
  )
}

/** Jam tampilan untuk jejak ketukan — format hh.mm. */
function jamSekarang() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`
}
