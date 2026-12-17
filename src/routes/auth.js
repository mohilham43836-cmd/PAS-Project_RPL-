const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { flash } = require('../middleware');

router.get('/login', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('login', { email: '' });
});
router.post('/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
  if (!u || !u.aktif || !bcrypt.compareSync(req.body.password || '', u.password_hash)) {
    res.locals.flash = { tipe: 'error', pesan: 'Email atau kata sandi salah.' };
    return res.status(401).render('login', { email });
  }
  req.session.regenerate(() => { req.session.userId = u.id; res.redirect('/'); });
});
router.get('/register', (req, res) => res.render('register', { nilai: {} }));
router.post('/register', (req, res) => {
  const nama = (req.body.nama || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';
  const galat = [];
  if (!nama) galat.push('Nama wajib diisi.');
  if (!/^\S+@\S+\.\S+$/.test(email)) galat.push('Format email tidak valid.');
  if (password.length < 6) galat.push('Kata sandi minimal 6 karakter.');
  if (!galat.length && db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) galat.push('Email sudah terdaftar.');
  if (galat.length) {
    res.locals.flash = { tipe: 'error', pesan: galat.join(' ') };
    return res.status(400).render('register', { nilai: { nama, email } });
  }
  db.prepare("INSERT INTO users (nama,email,password_hash,role) VALUES (?,?,?,'pemohon')")
    .run(nama, email, bcrypt.hashSync(password, 10));
  flash(req, 'ok', 'Pendaftaran berhasil. Silakan login.');
  res.redirect('/login');
});
router.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/login')));
module.exports = router;
