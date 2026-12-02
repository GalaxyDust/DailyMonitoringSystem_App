import { Component } from 'react'

/**
 * ErrorBoundary global — jaring pengaman terakhir (FRONTEND_STRUCTURE.md §4.6/§10).
 *
 * Bila satu halaman gagal render (mis. respons API berubah bentuk), TV
 * TIDAK boleh layar putih: tampilkan layar jujur + tombol muat ulang.
 * Galat dicatat ke console (bukan ditelan diam-diam).
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { galat: null }
  }

  static getDerivedStateFromError(galat) {
    return { galat }
  }

  componentDidCatch(galat, info) {
    console.error('DMS ErrorBoundary:', galat, info)
  }

  render() {
    if (this.state.galat) {
      return (
        <div className="nf" role="alert">
          <div className="nf-inner">
            <p className="nf-code" aria-hidden="true">
              !
            </p>
            <h1 className="nf-title">Layar gagal dimuat</h1>
            <p className="nf-msg">
              Terjadi kesalahan saat menampilkan halaman ini. Data di Excel tidak
              terpengaruh — coba muat ulang.
            </p>
            <div className="nf-aksi">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                ↻ Muat ulang
              </button>
              <a className="btn btn-outline" href="#/">
                ← Ke Beranda
              </a>
            </div>
            <p className="nf-catatan">{String(this.state.galat?.message ?? this.state.galat)}</p>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
