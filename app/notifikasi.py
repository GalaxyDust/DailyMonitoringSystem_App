"""Notifikasi webhook keluar (Tahap 13 — BACKEND_PLAN D7).

Mengirim satu POST JSON per kejadian penting (mis. baris baru masuk
karantina, pengawas folder bermasalah) ke URL di env
``DMS_ALERT_WEBHOOK_URL`` — misalnya webhook masuk Power Automate,
Teams, atau Slack. Kosong (default) berarti notifikasi mati total.

Pengaman:
- Tidak pernah melempar pengecualian ke pemanggil (log WARNING saja),
  jadi notifikasi tidak bisa menjatuhkan ingest/pengawas.
- Dibatasi satu kiriman per kunci per ``DMS_ALERT_MIN_JEDA_DETIK``
  detik (default 300) agar pengawas yang error berulang tidak
  membanjiri penerima.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
import urllib.request

logger = logging.getLogger(__name__)

_lock = threading.Lock()
_terakhir: dict[str, float] = {}


def _url_webhook() -> str:
    return os.environ.get("DMS_ALERT_WEBHOOK_URL", "").strip()


def _jeda_detik() -> float:
    try:
        return max(0.0, float(os.environ.get("DMS_ALERT_MIN_JEDA_DETIK", "300")))
    except ValueError:
        return 300.0


def _posting(url: str, payload: dict) -> None:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        resp.read()


def kirim_alert(judul: str, pesan: str, data: dict | None = None,
                kunci: str | None = None) -> bool:
    """Kirim satu notifikasi. True bila terkirim; False bila mati,
    tertahan throttle, atau pengiriman gagal."""
    url = _url_webhook()
    if not url:
        return False
    k = kunci or judul
    now = time.time()
    with _lock:
        if now - _terakhir.get(k, 0) < _jeda_detik():
            return False
        _terakhir[k] = now
    payload = {
        "judul": judul,
        "pesan": pesan,
        "teks": f"[{judul}] {pesan}",
        "waktu": time.strftime("%Y-%m-%d %H:%M:%S"),
        "data": data or {},
    }
    try:
        _posting(url, payload)
    except Exception:
        logger.warning("Gagal mengirim notifikasi webhook", exc_info=True)
        return False
    logger.info("Notifikasi terkirim: %s", judul)
    return True
