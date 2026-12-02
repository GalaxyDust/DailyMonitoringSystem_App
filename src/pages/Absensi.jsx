import { useEffect, useMemo, useRef, useState } from 'react'
import {
  LANGKAH_SESI,
  SIKLUS_ABSEN,
  STATUS_ABSEN,
  URUTAN_RINGKASAN,
} from '../constants'
import { usePlant } from '../hooks/usePlant'
import { useRole } from '../hooks/useRole'
import useDmsState from '../hooks/useDmsState'
import { postAbsensi, postBuka, postKonfirmasi } from '../api/client'
import { tanggalPendek, waktuSingkat, jamLengkap } from '../format'
import useNow from '../hooks/useNow'
import Toast from '../components/Toast'

/**
 * Halaman Absensi — `/absensi`. FRONTEND_STRUCTURE.md §4.7.
 *
 * Data LIVE: daftar nama & status dari `state.absensi.nama`, sesi dari
 * `state.sesi`. Ketukan chip langsung `POST /api/absensi` (perangkat `web`);
 * tombol konfirmasi memanggil `POST /api/konfirmasi`; Supervisor/DH dapat
 * membuka ulang sesi lewat `POST /api/buka` dengan alasan tercatat (hanya
 * tampil untuk role pdca/tl selama sesi terkonfirmasi).
 *
 * Aturan yang dipegang:
 * - Status Awal Hadir: semua nama mulai `hadir`, lapangan hanya menandai
 *   yang tidak hadir (ALUR §7.2).
 * - Siklus klik: hadir → sakit → izin → alpa → terlambat → belum pasti → …
 * - Setelah dikonfirmasi, chip terkunci; koreksi lewat Supervisor/DH
 *   (POST /api/buka) dengan alasan tercatat.
 * - Error 409 ditampilkan apa adanya — tidak gagal diam-diam.
 * - Tidak ada tombol upload di mana pun (Nol Langkah Tambahan §4.7).
 */
export default function Absensi() {
  const { plant } = usePlant()
  const { role } = useRole()
  const { state, online, refresh } = useDmsState({ plant, line: '*', demo: true })
  const now = useNow()

  const dikonfirmasi = state.absensi?.dikonfirmasi ?? false

  // Daftar lokal mengikuti respons server (polling 15 dtk + refresh setelah tiap POST).
  const [daftar, setDaftar] = useState(() => state.absensi?.nama ?? [])
  const [jejak, setJejak] = useState([])
  const [toast, setToast] = useState(null)
  const [tampilBuka, setTampilBuka] = useState(false)
  const [alasanBuka, setAlasanBuka] = useState('')
  const menyimpanRef = useRef(false)
  const bolehBukaUlang = dikonfirmasi && (role === 'pdca' || role === 'tl')

  useEffect(() => {
    if (!menyimpanRef.current) setDaftar(state.absensi?.nama ?? [])
  }, [state])

  // Ringkasan dihitung dari daftar, bukan angka hardcode.
  const hitung = useMemo(() => {
    const h = {}
    for (const n of daftar) h[n.status] = (h[n.status] ?? 0) + 1
    return h
  }, [daftar])

  const total = daftar.length
  const hadir = hitung.hadir ?? 0
  const persen = total ? Math.round((hadir / total) * 100) : 0

  /** Klik chip = maju satu langkah di SIKLUS_ABSEN → POST ke server. */
  async function putarStatus(nama) {
    if (dikonfirmasi || menyimpanRef.current) return
    const target = daftar.find((n) => n.nama === nama)
    if (!target) return

    const i = SIKLUS_ABSEN.indexOf(target.status)
    const berikut = SIKLUS_ABSEN[(i + 1) % SIKLUS_ABSEN.length]

    // Optimistic: ubah dulu di layar, batalkan bila server menolak.
    const sebelumnya = daftar
    menyimpanRef.current = true
    setDaftar((lama) => lama.map((n) => (n.nama === nama ? { ...n, status: berikut } : n)))
    setJejak((j) => [{ nama, dari: target.status, ke: berikut, jam: jamSekarang() }, ...j].slice(0, 5))

    try {
      await postAbsensi({ plant, line: '*', nama, status: berikut, perangkat: 'web' })
    } catch (e) {
      setDaftar(sebelumnya)
      setToast({
        nada: 'bad',
        pesan: e.status === 409
          ? 'Absensi sudah dikonfirmasi — koreksi lewat Supervisor/DH.'
          : `Gagal menyimpan ketukan: ${e.message}`,
      })
    } finally {
      menyimpanRef.current = false
      refresh()
    }
  }

  /** Konfirmasi: sisa `belum pasti` otomatis jadi `hadir` (server yang melakukan). */
  async function konfirmasi() {
    if (menyimpanRef.current || dikonfirmasi) return
    menyimpanRef.current = true
    try {
      await postKonfirmasi({ plant, line: '*', pelaku: role === 'tv' ? 'leader' : role })
      setToast({ nada: 'ok', pesan: 'Kehadiran dikonfirmasi. Sisa belum pasti dicatat hadir.' })
      setJejak([])
    } catch (e) {
      setToast({ nada: 'bad', pesan: `Gagal konfirmasi: ${e.message}` })
    } finally {
      menyimpanRef.current = false
      refresh()
    }
  }

  /** Supervisor/DH: buka ulang sesi (alasan wajib, tercatat di audit). */
  async function bukaUlang(event) {
    event.preventDefault()
    if (menyimpanRef.current || !alasanBuka.trim()) return
    menyimpanRef.current = true
    try {
      await postBuka({ plant, line: '*', pelaku: role, alasan: alasanBuka.trim() })
      setToast({ nada: 'ok', pesan: 'Sesi dibuka ulang. Absensi bisa dikoreksi lagi.' })
      setAlasanBuka('')
      setTampilBuka(false)
    } catch (e) {
      setToast({ nada: 'bad', pesan: `Gagal membuka ulang: ${e.message}` })
    } finally {
      menyimpanRef.current = false
      refresh()
    }
  }

  const sesi = state.sesi ?? {}

  return (
    <div className="ab">
      {/* ── Kepala ── */}
      <header className="ab-head">
        <div className="ab-brand">
          <img src="/logo-192.png" alt="" width="30" height="30" />
          <span>
            <b>DMS · {String(state.plant ?? plant).toUpperCase()}</b>
            <small>
              {state.label_line ?? 'Semua line'} · {tanggalPendek(state.tanggal)} · Shift {sesi.shift ?? '1'}
            </small>
          </span>
        </div>

        <div className="ab-head-meta">
          <span className="pl-meta-chip">{jamLengkap(now)}</span>
          <span className={`pill ${dikonfirmasi ? 'ok' : 'warn'}`}>
            <span className="dot" aria-hidden="true" />
            {dikonfirmasi ? 'DIKONFIRMASI' : 'DIBUKA'}
          </span>
          <a className="ab-kembali" href="#/">
            ← Beranda TV
          </a>
        </div>
      </header>

      {/* Pita status koneksi — selalu jujur */}
      <p className={`pita ${online ? 'live' : 'off'}`} role="status">
        {online ? (
          <>
            <b>TERHUBUNG</b> — ketukan langsung tercatat di server (perangkat{' '}
            <code>web</code>).
          </>
        ) : (
          <>
            <b>MODE CONTOH</b> — server tidak terjangkau; perubahan{' '}
            <b>tidak tersimpan</b>.
          </>
        )}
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
                      className={`abs-chip ${s.kelas}`.trim()}
                      onClick={() => putarStatus(n.nama)}
                      disabled={dikonfirmasi}
                      aria-label={`${n.nama}: ${s.label}${dikonfirmasi ? ' (terkunci)' : ' — ketuk untuk mengganti'}`}
                    >
                      <i className="abs-chip-av" aria-hidden="true">
                        {n.nama.slice(0, 2).toUpperCase()}
                      </i>
                      <span className="abs-chip-nama">{n.nama}</span>
                      <span className="abs-chip-st">{s.label}</span>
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
                <b>Ketukan terakhir:</b>{' '}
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
              {LANGKAH_SESI.map((l) => {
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
              Setiap ketukan tercatat di server dengan perangkat asalnya.
            </p>

            {bolehBukaUlang && (
              <div className="ab-buka">
                {!tampilBuka ? (
                  <button type="button" className="ab-buka-link" onClick={() => setTampilBuka(true)}>
                    Buka ulang sesi (Supervisor/DH)…
                  </button>
                ) : (
                  <form className="ab-buka-form" onSubmit={bukaUlang}>
                    <label htmlFor="alasan-buka">Alasan membuka ulang (tercatat di audit)</label>
                    <input
                      id="alasan-buka"
                      type="text"
                      value={alasanBuka}
                      onChange={(e) => setAlasanBuka(e.target.value)}
                      placeholder="mis. salah tandai nama…"
                      autoFocus
                      required
                    />
                    <div className="ab-buka-aksi">
                      <button type="button" className="btn btn-outline" onClick={() => setTampilBuka(false)}>
                        Batal
                      </button>
                      <button type="submit" className="btn btn-primary" disabled={!alasanBuka.trim()}>
                        BUKA ULANG SESI
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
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
                <dt>Sesi</dt>
                <dd>{sesi.sesi_id ?? '—'}</dd>
              </div>
              <div>
                <dt>Shift</dt>
                <dd>{sesi.shift ?? '1'}</dd>
              </div>
              <div>
                <dt>Dibuka</dt>
                <dd>{waktuSingkat(sesi.dibuka_pada)}</dd>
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
        Absensi tidak dipakai menilai orang · setiap ketukan tercatat di server
      </footer>

      <Toast
        pesan={toast?.pesan ?? null}
        nada={toast?.nada ?? 'bad'}
        onTutup={() => setToast(null)}
      />
    </div>
  )
}

/** Jam tampilan untuk jejak ketukan — format hh.mm. */
function jamSekarang() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`
}
