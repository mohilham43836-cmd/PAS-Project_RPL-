const router = require('express').Router();
const path = require('path');
const db = require('../db');
const { wajibLogin, wajibPeran, flash } = require('../middleware');
const { upload, pesanGalat, hapusFile } = require('../upload');
const { ubahStatus, buatNomorTiket, kirimNotifikasi, now } = require('../services');
const { STATUS, pilihanPetugas, WAJIB_CATATAN } = require('../workflow');

const UKURAN_HALAMAN = 20;

// Dashboard: daftar permohonan sesuai peran (FR-06, NFR-01, NFR-05)
router.get('/', wajibLogin, (req, res) => {
  const u = req.user;
  const halaman = Math.max(1, parseInt(req.query.hal) || 1);
  const status = STATUS.includes(req.query.status) ? req.query.status : '';
  const q = (req.query.q || '').trim();
  const where = []; const par = [];
  if (u.role === 'pemohon') { where.push('p.pemohon_id=?'); par.push(u.id); }
  if (status) { where.push('p.status=?'); par.push(status); }
  if (q) { where.push('(p.nomor_tiket LIKE ? OR us.nama LIKE ?)'); par.push(`%${q}%`, `%${q}%`); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const dasar = `FROM permohonan p JOIN users us ON us.id=p.pemohon_id JOIN jenis_dokumen j ON j.id=p.jenis_dokumen_id ${w}`;
  const total = db.prepare(`SELECT COUNT(*) c ${dasar}`).get(...par).c;
  const daftar = db.prepare(`SELECT p.*, us.nama AS pemohon, j.nama AS jenis ${dasar} ORDER BY p.diperbarui_pada DESC LIMIT ? OFFSET ?`)
    .all(...par, UKURAN_HALAMAN, (halaman - 1) * UKURAN_HALAMAN);
  res.render('dashboard', { daftar, total, halaman, jumlahHalaman: Math.max(1, Math.ceil(total / UKURAN_HALAMAN)), status, q, STATUS });
});

// Form pengajuan (FR-02)
function renderAjukan(res, kode, nilai = {}) {
  const jenis = db.prepare('SELECT * FROM jenis_dokumen WHERE aktif=1 ORDER BY nama').all();
  const syarat = db.prepare('SELECT * FROM persyaratan ORDER BY id').all();
  res.status(kode).render('ajukan', { jenis, syarat, nilai });
}
router.get('/ajukan', wajibPeran('pemohon'), (req, res) => renderAjukan(res, 200));

function jalankanUpload(req, res, next) {
  upload.any()(req, res, (err) => {
    if (err) { req.galatUnggah = pesanGalat(err); hapusFile(req.files); }
    next();
  });
}

router.post('/ajukan', wajibPeran('pemohon'), jalankanUpload, (req, res) => {
  const files = req.files || [];
  const nilai = { jenis_id: req.body.jenis_id, keperluan: req.body.keperluan };
  const gagal = (pesan) => { hapusFile(files); res.locals.flash = { tipe: 'error', pesan }; return renderAjukan(res, 400, nilai); };
  if (req.galatUnggah) { res.locals.flash = { tipe: 'error', pesan: req.galatUnggah }; return renderAjukan(res, 400, nilai); }

  const jenis = db.prepare('SELECT * FROM jenis_dokumen WHERE id=? AND aktif=1').get(req.body.jenis_id);
  if (!jenis) return gagal('Jenis dokumen wajib dipilih.');
  const syarat = db.prepare('SELECT * FROM persyaratan WHERE jenis_dokumen_id=?').all(jenis.id);
  const byField = Object.fromEntries(files.map(f => [f.fieldname, f]));
  const kurang = syarat.filter(s => s.wajib && !byField['berkas_' + s.id]).map(s => s.nama);
  if (kurang.length) return gagal('Berkas wajib belum diunggah: ' + kurang.join(', ') + '.');

  const id = db.transaction(() => {
    const t = now();
    const r = db.prepare('INSERT INTO permohonan (nomor_tiket,pemohon_id,jenis_dokumen_id,keperluan,status,dibuat_pada,diperbarui_pada) VALUES (?,?,?,?,?,?,?)')
      .run(buatNomorTiket(), req.user.id, jenis.id, (req.body.keperluan || '').trim(), 'Diajukan', t, t);
    const pid = r.lastInsertRowid;
    const ins = db.prepare('INSERT INTO berkas (permohonan_id,persyaratan_id,nama_file,path_file,ukuran,versi,diunggah_pada) VALUES (?,?,?,?,?,1,?)');
    for (const s of syarat) { const f = byField['berkas_' + s.id]; if (f) ins.run(pid, s.id, f.originalname, f.filename, f.size, t); }
    db.prepare('INSERT INTO riwayat_status (permohonan_id,status_lama,status_baru,catatan,diubah_oleh,waktu) VALUES (?,?,?,?,?,?)')
      .run(pid, null, 'Diajukan', 'Permohonan diajukan.', req.user.id, t);
    const tiket = db.prepare('SELECT nomor_tiket FROM permohonan WHERE id=?').get(pid).nomor_tiket;
    kirimNotifikasi(req.user.id, pid, `Permohonan ${tiket} berhasil diajukan.`);
    db.prepare("SELECT id FROM users WHERE role='petugas' AND aktif=1").all()
      .forEach(p => kirimNotifikasi(p.id, pid, `Permohonan baru ${tiket} menunggu pemeriksaan.`));
    return pid;
  })();
  flash(req, 'ok', 'Permohonan berhasil diajukan.');
  res.redirect('/permohonan/' + id);
});

// Ambil permohonan + cek hak akses
function ambilPermohonan(req, res) {
  const p = db.prepare(`SELECT p.*, us.nama AS pemohon, j.nama AS jenis FROM permohonan p
    JOIN users us ON us.id=p.pemohon_id JOIN jenis_dokumen j ON j.id=p.jenis_dokumen_id WHERE p.id=?`).get(req.params.id);
  if (!p) { res.status(404).render('error', { judul: '404 - Tidak Ditemukan', pesan: 'Permohonan tidak ditemukan.' }); return null; }
  if (req.user.role === 'pemohon' && p.pemohon_id !== req.user.id) {
    res.status(403).render('error', { judul: '403 - Akses Ditolak', pesan: 'Anda tidak berwenang melihat permohonan ini.' }); return null;
  }
  return p;
}

// Detail: status, berkas, riwayat (FR-06)
router.get('/permohonan/:id', wajibLogin, (req, res) => {
  const p = ambilPermohonan(req, res); if (!p) return;
  const berkas = db.prepare(`SELECT b.*, s.nama AS syarat FROM berkas b JOIN persyaratan s ON s.id=b.persyaratan_id
    WHERE b.permohonan_id=? ORDER BY s.id, b.versi DESC`).all(p.id);
  const riwayat = db.prepare(`SELECT r.*, u.nama AS oleh FROM riwayat_status r JOIN users u ON u.id=r.diubah_oleh
    WHERE r.permohonan_id=? ORDER BY r.id ASC`).all(p.id);
  const syarat = db.prepare('SELECT * FROM persyaratan WHERE jenis_dokumen_id=? ORDER BY id').all(p.jenis_dokumen_id);
  const terakhirRevisi = riwayat.filter(r => r.status_baru === 'Perlu Revisi').pop();
  res.render('detail', { p, berkas, riwayat, syarat, pilihan: pilihanPetugas(p.status), WAJIB_CATATAN, terakhirRevisi });
});

// Ubah status oleh petugas (FR-04, FR-05)
router.post('/permohonan/:id/status', wajibPeran('petugas'), (req, res) => {
  const hasil = ubahStatus(parseInt(req.params.id), req.body.status_baru, req.body.catatan, req.user.id);
  if (!hasil.ok) { flash(req, 'error', hasil.pesan); return res.status(400).redirect('/permohonan/' + req.params.id); }
  flash(req, 'ok', 'Status berhasil diperbarui.');
  res.redirect('/permohonan/' + req.params.id);
});

// Unggah ulang setelah revisi (FR-08)
router.post('/permohonan/:id/unggah-ulang', wajibPeran('pemohon'), jalankanUpload, (req, res) => {
  const files = req.files || [];
  const kembali = '/permohonan/' + req.params.id;
  const p = db.prepare('SELECT * FROM permohonan WHERE id=?').get(req.params.id);
  if (!p || p.pemohon_id !== req.user.id) { hapusFile(files); return res.status(403).render('error', { judul: '403 - Akses Ditolak', pesan: 'Anda tidak berwenang.' }); }
  if (req.galatUnggah) { flash(req, 'error', req.galatUnggah); return res.redirect(kembali); }
  if (p.status !== 'Perlu Revisi') { hapusFile(files); flash(req, 'error', 'Unggah ulang hanya dapat dilakukan saat status "Perlu Revisi".'); return res.redirect(kembali); }
  if (!files.length) { flash(req, 'error', 'Pilih minimal satu berkas untuk diunggah.'); return res.redirect(kembali); }
  const syaratSah = new Set(db.prepare('SELECT id FROM persyaratan WHERE jenis_dokumen_id=?').all(p.jenis_dokumen_id).map(s => 'berkas_' + s.id));
  if (files.some(f => !syaratSah.has(f.fieldname))) { hapusFile(files); flash(req, 'error', 'Berkas tidak sesuai persyaratan.'); return res.redirect(kembali); }
  db.transaction(() => {
    for (const f of files) {
      const sid = parseInt(f.fieldname.replace('berkas_', ''));
      const v = (db.prepare('SELECT MAX(versi) m FROM berkas WHERE permohonan_id=? AND persyaratan_id=?').get(p.id, sid).m || 0) + 1;
      db.prepare('INSERT INTO berkas (permohonan_id,persyaratan_id,nama_file,path_file,ukuran,versi,diunggah_pada) VALUES (?,?,?,?,?,?,?)')
        .run(p.id, sid, f.originalname, f.filename, f.size, v, now());
    }
    ubahStatus(p.id, 'Diperiksa', 'Berkas diunggah ulang oleh pemohon.', req.user.id, { sistem: true });
    db.prepare("SELECT id FROM users WHERE role='petugas' AND aktif=1").all()
      .forEach(u => kirimNotifikasi(u.id, p.id, `Pemohon mengunggah ulang berkas untuk ${p.nomor_tiket}.`));
  })();
  flash(req, 'ok', 'Berkas berhasil diunggah ulang. Permohonan diperiksa kembali.');
  res.redirect(kembali);
});

// Unduh berkas (hanya pemilik / petugas / admin)
router.get('/berkas/:id', wajibLogin, (req, res) => {
  const b = db.prepare('SELECT b.*, p.pemohon_id FROM berkas b JOIN permohonan p ON p.id=b.permohonan_id WHERE b.id=?').get(req.params.id);
  if (!b) return res.status(404).render('error', { judul: '404 - Tidak Ditemukan', pesan: 'Berkas tidak ditemukan.' });
  if (req.user.role === 'pemohon' && b.pemohon_id !== req.user.id) {
    return res.status(403).render('error', { judul: '403 - Akses Ditolak', pesan: 'Anda tidak berwenang mengakses berkas ini.' });
  }
  const { UPLOAD_DIR } = require('../upload');
  res.download(path.join(UPLOAD_DIR, b.path_file), b.nama_file);
});

// Notifikasi (FR-07)
router.get('/notifikasi', wajibLogin, (req, res) => {
  const daftar = db.prepare('SELECT * FROM notifikasi WHERE user_id=? ORDER BY id DESC LIMIT 100').all(req.user.id);
  res.render('notifikasi', { daftar });
});
router.post('/notifikasi/baca', wajibLogin, (req, res) => {
  db.prepare('UPDATE notifikasi SET dibaca=1 WHERE user_id=?').run(req.user.id);
  res.redirect('/notifikasi');
});
module.exports = router;
