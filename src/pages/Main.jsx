import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { PILARS, PLANTS } from '../constants'
import { usePlant } from '../hooks/usePlant'
import useDmsState from '../hooks/useDmsState'
import { hariSaja, jamDataExcel, tanggalPapan, tanggalPendek } from '../format'
import Toast from '../components/Toast'
import useNow from '../hooks/useNow'
import { jamLengkap } from '../format'

/**
 * Landing TV (A-01) — route `/`.
 * Acuan desain: docs/mockup/index.html, layar "LANDING · TV (A-01)".
 *
 * Data LIVE dari `GET /api/state` (polling 15 dtk). Selama server tak
 * terjangkau, layar tetap tampil dengan contoh (`data/demoState.js`)
 * + pita META_CONTOH — tidak pernah kosong, tidak pernah berpura-pura live.
 *
 * Aturan desain yang dipegang (docs/FRONTEND_STRUCTURE.md §9 & §5):
 * - Layar TV: font besar, kontras tinggi, jarak lega.
 * - TANPA tautan /dashboard dalam bentuk apa pun (A-02).
 * - Delivery & Teknik tampil "menunggu berkas" — bukan "0 kasus" (Status Berkas Jujur).
 * - Warna pilar dari konstanta, bukan hardcode di sini.
 */

const KELAS_STATUS = {
  tersinkron: 'ok',
  belum_diisi: 'warn',
  belum_tersinkron: 'bad',
  menunggu_berkas: 'warn',
}

/** Label status untuk layar TV: spasi, bukan garis bawah. */
function labelStatus(status) {
  return String(status ?? '').replace(/_/g, ' ')
}

function PilarCard({ pilar }) {
  const kelas = KELAS_STATUS[pilar.status] ?? 'warn'

  return (
    <a
      className={`pilar ${pilar.key}${pilar.teksGelap ? ' dark' : ''}`}
      href={`#/pilar/${pilar.key}`}
      aria-label={`${pilar.nama} — ${labelStatus(pilar.status)}`}
      data-num={pilar.nomor}
    >
      <div className="head">
        <span className="num">{pilar.nomor}</span>
        <span className="nama">{pilar.nama}</span>
      </div>

      <div className="body">
        <p className="desc">{pilar.deskripsi}</p>

        <p className="sheet">
          {pilar.terdaftar ? (
            <>
              berkas <code>{pilar.sheet}</code> · {pilar.kasus} kasus ·{' '}
              <code className={`st ${kelas}`}>{labelStatus(pilar.status)}</code>
            </>
          ) : (
            <>
              berkas <code>{pilar.sheet}</code> · status{' '}
              <code className={`st ${kelas}`}>{labelStatus(pilar.status)}</code>
            </>
          )}
        </p>

        <span className="go">{pilar.terdaftar ? 'BUKA HALAMAN →' : 'LIHAT STATUS →'}</span>
      </div>
    </a>
  )
}

export default function Main() {
  const { plant } = usePlant()
  const { state, online } = useDmsState({ plant, line: '*', demo: true })
  const now = useNow()
  const lokasi = useLocation()
  const navigate = useNavigate()
  const [toast, setToast] = useState(() =>
    lokasi.state?.ditolakDari
      ? { nada: 'bad', pesan: 'Hanya PDCA & TL yang boleh membuka Dashboard.' }
      : null,
  )

  // Pintasan keyboard TV: "A" → Absensi (padanan tombol A di tv.html lama).
  useEffect(() => {
    function onKey(e) {
      const tag = e.target?.tagName ?? ''
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return
      if (e.key === 'a' || e.key === 'A') window.location.hash = '#/absensi'
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Bersihkan router state agar muat ulang tidak memunculkan toast lagi.
  useEffect(() => {
    if (lokasi.state?.ditolakDari) navigate('/', { replace: true, state: null })
  }, [lokasi.state, navigate])

  const plantLabel = PLANTS.find((p) => p.kode === plant)?.panjang ?? plant
  const jamData = jamDataExcel(state)
  const tanggal = tanggalPapan(state.tanggal)
  const hari = hariSaja(state.tanggal)

  const ring = Object.fromEntries((state.ringkasan ?? []).map((r) => [r.key, r]))
  const hal = Object.fromEntries((state.halaman ?? []).map((h) => [h.key, h]))
  const pilarTampil = PILARS.map((p) => {
    const r = ring[p.key]
    const h = hal[p.key]
    const terdaftar = h?.terdaftar ?? false
    return {
      ...p,
      sheet: h?.berkas?.[0]?.sheet ?? 'belum didaftarkan',
      kasus: r?.jumlah ?? 0,
      status: r?.status ?? h?.status ?? 'belum_diisi',
      terdaftar,
    }
  })

  const sesi = state.sesi ?? {}
  const dikonfirmasi = state.absensi?.dikonfirmasi ?? false
  const hadir = state.absensi?.hitung?.hadir ?? 0
  const total = state.absensi?.total ?? 0
  const qrSrc = online && sesi.token ? `/qr/${sesi.token}.png` : '/qr-contoh.png'
  const qrTujuan = sesi.token ? `/s/${sesi.token}` : '/s/<token>'

  return (
    <div className="screen">
      {/* Pita kejujuran: hanya tampil saat memang bukan data live hari ini */}
      {!online && (
        <p className="pita off" role="status">
          <b>MODE CONTOH</b> — server tidak terjangkau; isi memakai contoh statis.
        </p>
      )}
      {online && state.demo && (
        <p className="pita demo" role="status">
          <b>MODE DEMO</b> — papan menampilkan tanggal data {tanggalPendek(state.tanggal)}{' '}
          (terpadat), bukan hari ini.
        </p>
      )}

      {/* ── Header papan: identitas + jam ── */}
      <header className="board-head">
        <div className="brand">
          <img src="/logo-192.png" alt="" width="52" height="52" />
          <h1>
            DMS
            <small>Daily Monitoring System · Garudafood</small>
          </h1>
        </div>

        <div className="head-spacer" />

        <div className="chip">
          <b>{String(state.plant ?? plant).toUpperCase()}</b>
          <span>{plantLabel}</span>
        </div>

        <div className="chip">
          <b>{tanggal}</b>
          <span>
            {hari} · Shift {sesi.shift ?? '1'}
          </span>
        </div>

        <div className="chip gold">
          <b className="big">{jamLengkap(now)}</b>
          <span>WIB · data Excel {jamData}</span>
        </div>
      </header>

      {/* ── Isi: panel QR (kiri) + menu pilar (kanan) ── */}
      <div className="landing-main">
        <aside className="qr-panel" aria-label="Panel QR absensi">
          <p className="qr-kicker">ABSENSI DULU</p>

          <h2 className="qr-title">
            PINDAI
            <br />
            UNTUK ABSEN
          </h2>

          <div className="qr-box">
            <img src={qrSrc} alt="QR absensi sesi berjalan" width="212" height="212" />
          </div>

          <p className="qr-meta">
            <b>Sesi {sesi.sesi_id ?? '—'}</b>
            <br />
            {qrTujuan} · berlaku untuk shift ini saja · dapat dicabut Admin
          </p>

          <span className={`pill ${dikonfirmasi ? 'ok' : 'open'}`}>
            <span className={`dot${dikonfirmasi ? '' : ' blink'}`} aria-hidden="true" />
            {dikonfirmasi ? 'KEHADIRAN DIKONFIRMASI' : 'SESI DIBUKA'}
          </span>

          <p className="hadir">
            Hadir <b>{hadir}</b> / {total} orang
          </p>
        </aside>

        <section className="menu-pilar" aria-label="Menu pilar DMS">
          <div className="menu-title">
            <h2>MENU PILAR</h2>
            <span>satu divisi per layar · kolom mengikuti Excel · angka baca-saja</span>
          </div>

          <div className="pillars">
            {pilarTampil.map((pilar) => (
              <PilarCard key={pilar.key} pilar={pilar} />
            ))}

            {/* Kartu penanda rotasi TV — bukan tautan (A-02). */}
            <article className="pilar ringkasan" aria-label="Ringkasan putaran">
              <div className="head">
                <span className="num">∑</span>
                <span className="nama">RINGKASAN</span>
              </div>
              <div className="body">
                <p className="desc">Akhir putaran — rekap lima divisi hari ini</p>
                <p className="sheet">rotasi TV lantai memakai halaman TV (tv.html)</p>
                <span className="go muted">BUKAN BAGIAN APLIKASI INI</span>
              </div>
            </article>
          </div>
        </section>
      </div>

      {/* ── Footer strip ── */}
      <footer className="strip">
        <span>
          <b>Alur:</b> absensi → divisi → review → kunci
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <b>Sumber:</b> Excel (baca-saja)
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <b>Data:</b> {tanggal} · {jamData}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <b>Nol upload</b>
        </span>
        <span>
          tekan <b>A</b> = Absensi
        </span>
        <span aria-hidden="true">·</span>
        <span className="a01">A-01 · TAMPIL DI SEMUA TV · TANPA LOGIN</span>
      </footer>

      <Toast
        pesan={toast?.pesan ?? null}
        nada={toast?.nada ?? 'bad'}
        onTutup={() => setToast(null)}
      />
    </div>
  )
}
