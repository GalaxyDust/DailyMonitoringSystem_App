#!/usr/bin/env node
/**
 * Penjaga dependensi — dijalankan otomatis sebelum `npm run dev` / `npm run build`.
 *
 * Tujuannya: kalau `node_modules` tidak sinkron dengan `package.json`,
 * muncul pesan yang jelas dalam Bahasa Indonesia + langkah perbaikannya,
 * bukan error Vite yang membingungkan seperti:
 *
 *   [plugin:vite:import-analysis] Failed to resolve import "react-router-dom"
 *
 * Skrip ini hanya memakai modul bawaan Node — tidak menambah dependency.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const akar = join(dirname(fileURLToPath(import.meta.url)), '..')

let pkg
try {
  pkg = JSON.parse(readFileSync(join(akar, 'package.json'), 'utf8'))
} catch {
  console.error('\n[check-deps] Tidak bisa membaca package.json.\n')
  process.exit(1)
}

const wajib = Object.keys(pkg.dependencies ?? {})
const hilang = wajib.filter((nama) => !existsSync(join(akar, 'node_modules', nama, 'package.json')))

// node_modules yang belum ada sama sekali = pesan berbeda (lebih ramah).
const belumInstall = !existsSync(join(akar, 'node_modules'))

if (hilang.length === 0) {
  process.exit(0)
}

const garis = '─'.repeat(64)

console.error(`\n${garis}`)
console.error('  DEPENDENSI BELUM TERPASANG')
console.error(garis)
console.error(`\n  Folder : ${akar}`)
console.error(`  Hilang : ${hilang.join(', ')}`)
console.error('\n  package.json sudah benar, tetapi isi node_modules belum')
console.error('  mengikuti daftar tersebut. Ini penyebab error Vite:')
console.error('    Failed to resolve import "..."')
console.error('\n  PERBAIKI — jalankan di folder ini:')
console.error('\n    npm ci')
console.error('\n  Bila masih gagal, hapus dulu lalu pasang ulang:')
console.error('\n    rm -rf node_modules package-lock.json')
console.error('    npm install')
console.error('\n  (Windows CMD/PowerShell: ganti "rm -rf" dengan')
console.error('    rmdir /s /q node_modules  lalu  del package-lock.json)')

if (belumInstall) {
  console.error('\n  Catatan: node_modules belum ada sama sekali — belum pernah')
  console.error('  menjalankan npm install di folder ini.')
}

console.error(`\n${garis}\n`)
process.exit(1)
