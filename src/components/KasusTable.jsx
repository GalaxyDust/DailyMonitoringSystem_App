import StatusPill from './StatusPill'

/**
 * Tabel kasus — FRONTEND_STRUCTURE.md §4.6.
 *
 * `kolom` berasal dari kontrak Excel (Kolom Statis) — frontend TIDAK boleh
 * menambah/menghapus kolom. Bobot dipakai sebagai `fr` grid, jadi proporsi
 * kolom mengikuti `bobot` dari API.
 *
 * `baris[].sel` sejajar indeks dengan `kolom[]`.
 * Kolom status memakai StatusPill; sel PIC ber-`flag` diberi ⚠ + tooltip.
 *
 * Maks 7 baris dari API; layar menampilkan semuanya (sudah 7).
 */
export default function KasusTable({ kolom = [], baris = [], sheet, judul = 'Kasus' }) {
  const adaBaris = baris.length > 0

  // Indeks kolom PIC & Status supaya bisa diperlakukan khusus.
  const idxPic = kolom.findIndex((k) => k.nama.toUpperCase() === 'PIC')
  const idxStatus = kolom.findIndex((k) => k.nama.toUpperCase() === 'STATUS')

  const kisi = kolom.map((k) => `${k.bobot}fr`).join(' ')

  return (
    <section className="kasus-wrap">
      <div className="kasus-head">
        <h2>Kasus · {sheet}</h2>
        <p>
          {adaBaris ? `${baris.length} baris · ` : ''}
          {kolom.length} kolom · kolom ikut kontrak Excel
        </p>
      </div>

      {adaBaris ? (
        <div className="kasus-scroll">
          <div className="kasus-table" style={{ '--kisi': kisi }} role="table">
            <div className="kasus-baris kasus-th" role="row">
              {kolom.map((k) => (
                <span key={k.nama} role="columnheader">
                  {k.nama}
                </span>
              ))}
            </div>

            {baris.map((b, i) => (
              <div
                className={`kasus-baris kasus-tr ${String(b.status).toLowerCase()}`}
                key={b.kunci ?? `baris-${i}`}
                role="row"
              >
                {kolom.map((k, j) => {
                  const isi = b.sel?.[j] ?? ''

                  if (j === idxStatus) {
                    return (
                      <span key={k.nama} role="cell">
                        <StatusPill status={isi} kecil />
                      </span>
                    )
                  }

                  if (j === idxPic && b.flag) {
                    return (
                      <span key={k.nama} role="cell" className="kasus-pic">
                        {isi}
                        <span className="flag-ico" title={b.flag} aria-label={`Perlu dicek: ${b.flag}`}>
                          ⚠
                        </span>
                      </span>
                    )
                  }

                  return (
                    <span key={k.nama} role="cell" title={isi}>
                      {isi}
                    </span>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="kasus-kosong">
          Divisi ini belum punya berkas terdaftar. Kolom di atas adalah kontrak
          tetapnya — isinya menyusul begitu berkas didaftarkan.
        </p>
      )}

      {baris.some((b) => b.flag) && (
        <p className="kasus-catatan">
          ⚠ = nilai perlu dicek; arahkan kursor ke ikon untuk alasannya.
        </p>
      )}

      {adaBaris && (
        <p className="kasus-catatan">
          Menampilkan {baris.length} baris terbaru{judul ? ` dari ${judul}` : ''}.
          Angka dari Excel; koreksi web Admin/TL ditandai di dashboard.
        </p>
      )}
    </section>
  )
}
