const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { wajibPeran, flash } = require('../middleware');

router.use(wajibPeran('admin'));

// Kelola jenis dokumen & persyaratan (FR-10)
router.get('/jenis', (req, res) => {
  const jenis = db.prepare('SELECT * FROM jenis_dokumen ORDER BY nama').all();
  const syarat = db.prepare('SELECT * FROM persyaratan ORDER BY id').all();
  res.render('admin/jenis', { jenis, syarat });
});
router.post('/jenis', (req, res) => {
  const nama = (req.body.nama || '').trim();
  if (!nama) { flash(req, 'error', 'Nama jenis dokumen wajib diisi.'); return res.redirect('/admin/jenis'); }
  try {
    db.prepare('INSERT INTO jenis_dokumen (nama,deskripsi) VALUES (?,?)').run(nama, (req.body.deskripsi || '').trim());
    flash(req, 'ok', 'Jenis dokumen ditambahkan.');
  } catch { flash(req, 'error', 'Nama jenis dokumen sudah ada.'); }
  res.redirect('/admin/jenis');
});
router.post('/jenis/:id/toggle', (req, res) => {
  db.prepare('UPDATE jenis_dokumen SET aktif = 1 - aktif WHERE id=?').run(req.params.id);
  res.redirect('/admin/jenis');
});
router.post('/jenis/:id/persyaratan', (req, res) => {
  const nama = (req.body.nama || '').trim();
  if (!nama) { flash(req, 'error', 'Nama persyaratan wajib diisi.'); return res.redirect('/admin/jenis'); }
  db.prepare('INSERT INTO persyaratan (jenis_dokumen_id,nama,wajib) VALUES (?,?,?)').run(req.params.id, nama, req.body.wajib ? 1 : 0);
  flash(req, 'ok', 'Persyaratan ditambahkan.');
  res.redirect('/admin/jenis');
});

// Kelola akun
router.get('/users', (req, res) => {
  res.render('admin/users', { users: db.prepare('SELECT id,nama,email,role,aktif FROM users ORDER BY id').all() });
});
router.post('/users', (req, res) => {
  const { nama, email, password, role } = req.body;
  if (!nama || !/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 6 || !['pemohon', 'petugas', 'admin'].includes(role)) {
    flash(req, 'error', 'Data akun tidak valid (nama, email, kata sandi ≥ 6 karakter, peran).'); return res.redirect('/admin/users');
  }
  try {
    db.prepare('INSERT INTO users (nama,email,password_hash,role) VALUES (?,?,?,?)').run(nama.trim(), email.trim().toLowerCase(), bcrypt.hashSync(password, 10), role);
    flash(req, 'ok', 'Akun ditambahkan.');
  } catch { flash(req, 'error', 'Email sudah terdaftar.'); }
  res.redirect('/admin/users');
});
router.post('/users/:id/toggle', (req, res) => {
  if (parseInt(req.params.id) === req.user.id) { flash(req, 'error', 'Anda tidak dapat menonaktifkan akun sendiri.'); return res.redirect('/admin/users'); }
  db.prepare('UPDATE users SET aktif = 1 - aktif WHERE id=?').run(req.params.id);
  res.redirect('/admin/users');
});
module.exports = router;
