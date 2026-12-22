import { INDEKS_HARIAN, KOLOM_KPI, ST_JUDUL, ST_WARNA } from '../data/tampilanPilar'

/**
 * Grid KPI per periode — FRONTEND_STRUCTURE.md §4.6.
 *
 * Kolom: Item · Target · S1 · S2 · S3 · Harian · Minggu · Bulan
 * Sel berwarna mengikuti kode `st` dari API (§1.8):
 *   0 biru (sesuai) · 1/2 merah (di bawah/lewat) · 3 abu (kosong)
 *
 * Kolom **Harian** ditandai `now` karena itu periode yang sedang tampil.
 * Bila `kpi` kosong (divisi belum terdaftar) tampilkan catatan jujur,
 * bukan tabel kosong tanpa penjelasan.
 */
export default function KpiGrid({ kpi = [], warna }) {
  if (!kpi.length) {
    return (
      <section className="kpi-wrap">
        <div className="kpi-head">
          <h2>KPI harian · target vs realisasi</h2>
        </div>
        <p className="kpi-kosong">
          Belum ada baris KPI. Divisi ini belum punya berkas terdaftar, jadi tidak
          ada angka yang bisa ditampilkan — bukan nol.
        </p>
      </section>
    )
  }

  return (
    <section className="kpi-wrap">
      <div className="kpi-head">
        <h2>KPI harian · target vs realisasi</h2>
        {/* Garis warna pilar sebagai penanda halaman (bukan hiasan). */}
        <i className="kpi-aksen" style={{ background: warna }} aria-hidden="true" />
      </div>

      <div className="kpi-scroll">
        <table className="kpi-table">
          <thead>
            <tr>
              <th scope="col" className="kpi-item">
                KPI harian
              </th>
              {KOLOM_KPI.map((k, i) => (
                <th
                  key={k}
                  scope="col"
                  /* KOLOM_KPI[0] = Target, lalu 6 periode. Harian = index 3 periode. */
                  className={i === INDEKS_HARIAN + 1 ? 'now' : undefined}
                >
                  {k}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {kpi.map((baris) => (
              <tr key={baris.item}>
                <th scope="row" className="kpi-item">
                  {baris.item}
                </th>

                <td className="cell target">{baris.target}</td>

                {baris.vals.map((v, i) => (
                  <td
                    key={`${baris.item}-${i}`}
                    className={`cell st${v.st}${i === INDEKS_HARIAN ? ' now' : ''}`}
                    style={{ background: ST_WARNA[v.st], color: v.st === 3 ? '#2B2B28' : '#fff' }}
                    title={`${baris.item} · ${KOLOM_KPI[i + 1]}: ${v.v} — ${ST_JUDUL[v.st]}`}
                    aria-label={`${baris.item} ${KOLOM_KPI[i + 1]} ${v.v}, ${ST_JUDUL[v.st]}`}
                  >
                    {v.v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
