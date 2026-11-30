/**
 * Daftar PICA terbuka — FRONTEND_STRUCTURE.md §4.6.
 *
 * Sumber: `baris[]` + `kolom[]` dari API — TIDAK ada field `pica` terpisah.
 * Aturan: ambil baris dengan `status !== 'CLOSE'`, maksimal 4 kartu.
 *
 * Kolom yang ditampilkan dicari berdasarkan NAMA kolom, karena nama kolom
 * berbeda antar divisi ("Problem" vs "Problem Statement", "Action Plan" vs
 * "Corrective / Preventive"). Kalau tidak ditemukan, dilewati dengan aman.
 */

/** Cari nilai sel berdasarkan daftar kemungkinan nama kolom. */
function ambil(sel, kolom, kemungkinan) {
  for (const nama of kemungkinan) {
    const i = kolom.findIndex((k) => k.nama.toLowerCase() === nama.toLowerCase())
    if (i >= 0 && sel[i] !== undefined) return sel[i]
  }
  return ''
}

export default function PicaList({ baris = [], kolom = [] }) {
  const terbuka = baris.filter((b) => String(b.status).toUpperCase() !== 'CLOSE').slice(0, 4)

  if (!terbuka.length) {
    return (
      <section className="pica-wrap">
        <div className="pica-head">
          <h2>PICA · problem &amp; rootcause</h2>
        </div>
        <p className="pica-kosong">
          Tidak ada PICA terbuka — semua kasus pada tanggal ini berstatus{' '}
          <strong>CLOSE</strong>. Ini keadaan baik, bukan data yang hilang.
        </p>
      </section>
    )
  }

  return (
    <section className="pica-wrap">
      <div className="pica-head">
        <h2>PICA · problem &amp; rootcause</h2>
        <p>{terbuka.length} terbuka · maksimal 4 ditampilkan</p>
      </div>

      <div className="pica-grid">
        {terbuka.map((b, i) => {
          const problem = ambil(b.sel, kolom, ['Problem', 'Problem Statement', 'Temuan / Work Order'])
          const cause = ambil(b.sel, kolom, ['Root Cause', 'RootCause', 'Sebab'])
          const action = ambil(b.sel, kolom, ['Action Plan', 'Corrective / Preventive', 'Tindakan'])
          const pic = ambil(b.sel, kolom, ['PIC'])
          const due = ambil(b.sel, kolom, ['Due', 'Tgl', 'Tanggal', 'Date'])

          return (
            <article className="pica-item" key={b.kunci ?? `pica-${i}`}>
              <p className="pica-problem">{problem || '—'}</p>

              <dl className="pica-kv">
                <div>
                  <dt>Root cause</dt>
                  <dd>{cause || '—'}</dd>
                </div>
                <div>
                  <dt>Action</dt>
                  <dd>{action || '—'}</dd>
                </div>
              </dl>

              <p className="pica-meta">
                <span>
                  PIC <b>{pic || '—'}</b>
                </span>
                <span>
                  Due <b>{due || '—'}</b>
                </span>
                <span className={`pill-sm ${String(b.status).toLowerCase()}`}>
                  {String(b.status).toUpperCase()}
                </span>
              </p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
