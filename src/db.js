const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'app.db');
if (DB_PATH !== ':memory:') fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new Database(DB_PATH);
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('pemohon','petugas','admin')),
  aktif INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS jenis_dokumen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL UNIQUE,
  deskripsi TEXT DEFAULT '',
  aktif INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS persyaratan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  jenis_dokumen_id INTEGER NOT NULL REFERENCES jenis_dokumen(id),
  nama TEXT NOT NULL,
  wajib INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS permohonan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor_tiket TEXT NOT NULL UNIQUE,
  pemohon_id INTEGER NOT NULL REFERENCES users(id),
  jenis_dokumen_id INTEGER NOT NULL REFERENCES jenis_dokumen(id),
  keperluan TEXT DEFAULT '',
  status TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL,
  diperbarui_pada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS berkas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  permohonan_id INTEGER NOT NULL REFERENCES permohonan(id),
  persyaratan_id INTEGER NOT NULL REFERENCES persyaratan(id),
  nama_file TEXT NOT NULL,
  path_file TEXT NOT NULL,
  ukuran INTEGER NOT NULL,
  versi INTEGER NOT NULL DEFAULT 1,
  diunggah_pada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS riwayat_status (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  permohonan_id INTEGER NOT NULL REFERENCES permohonan(id),
  status_lama TEXT,
  status_baru TEXT NOT NULL,
  catatan TEXT DEFAULT '',
  diubah_oleh INTEGER NOT NULL REFERENCES users(id),
  waktu TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifikasi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  permohonan_id INTEGER REFERENCES permohonan(id),
  pesan TEXT NOT NULL,
  dibaca INTEGER NOT NULL DEFAULT 0,
  waktu TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_perm_pemohon ON permohonan(pemohon_id);
CREATE INDEX IF NOT EXISTS idx_perm_status ON permohonan(status);
`);

module.exports = db;
