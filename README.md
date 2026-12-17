# Sistem Pelacakan (Tracking) Permohonan Dokumen Administrasi

Proyek PAS Rekayasa Perangkat Lunak 2026 (Proyek 11), Program Studi Sarjana Teknik Komputer, Universitas Borneo Tarakan.

Aplikasi web untuk melacak status permohonan dokumen administrasi: pemohon mengajukan permohonan dan mengunggah persyaratan, petugas memeriksa dan mengubah status, administrator mengelola data master dan melihat rekap.

## Teknologi
Node.js (≥ 18) · Express · EJS · SQLite (better-sqlite3) · express-session · bcryptjs · multer

## Cara Menjalankan
```bash
npm install
npm start          # http://localhost:3000
```
Basis data `data/app.db` dan data contoh dibuat otomatis saat pertama kali dijalankan.

Akun contoh (data fiktif):

| Peran | Email | Kata sandi |
|---|---|---|
| Administrator | admin@contoh.id | admin123 |
| Petugas | petugas@contoh.id | petugas123 |
| Pemohon | pemohon@contoh.id | pemohon123 |

Pemohon baru juga dapat mendaftar sendiri lewat halaman `/register`.

Variabel lingkungan opsional: `PORT`, `SESSION_SECRET`, `DB_PATH`, `UPLOAD_DIR`.

## Pengujian
```bash
npm test
```
Setiap test diberi label TC-01 s.d. TC-13 sesuai tabel kasus uji pada laporan. NFR-05 (tampilan ponsel dan ≤ 3 klik) diuji manual.

## Fitur dan Kebutuhan
| Kebutuhan | Fitur |
|---|---|
| FR-01 | Login berdasarkan peran |
| FR-02 | Pengajuan permohonan dengan nomor tiket otomatis |
| FR-03 | Unggah persyaratan (PDF/JPG/PNG, maks. 2 MB) |
| FR-04 | Pemeriksaan dan catatan kekurangan |
| FR-05 | Perubahan status dengan alur tervalidasi |
| FR-06 | Status dan riwayat status |
| FR-07 | Notifikasi dalam aplikasi |
| FR-08 | Unggah ulang setelah "Perlu Revisi" |
| FR-09 | Rekap per periode, status, dan jenis dokumen |
| FR-10 | Kelola jenis dokumen, persyaratan, dan akun |

Alur status: Diajukan → Diperiksa → (Perlu Revisi → Diperiksa) atau Diproses → Selesai/Ditolak.

## Struktur
```
src/        app.js, server.js, db.js, seed.js, workflow.js, services.js, middleware.js, upload.js, routes/
views/      templat EJS
public/     style.css
test/       app.test.js
uploads/    berkas unggahan (tidak masuk Git)
```

## Keterbatasan
- Belum ada proteksi CSRF dan pembatasan percobaan login.
- Sesi disimpan di memori (hilang saat server dimulai ulang).
- Notifikasi hanya di dalam aplikasi; data hanya data contoh.
