const express = require('express');
const session = require('express-session');
const path = require('path');
const seed = require('./seed');
const { muatUser } = require('./middleware');

seed();
const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'ganti-rahasia-ini-di-produksi',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax' },
}));
app.use(muatUser);
app.use((req, res, next) => {
  res.locals.tgl = (iso) => iso ? new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium', timeStyle: 'short' }) : '-';
  res.locals.badge = (s) => 'badge s-' + s.toLowerCase().replace(/\s+/g, '-');
  next();
});

app.use(require('./routes/auth'));
app.use(require('./routes/permohonan'));
app.use(require('./routes/rekap'));
app.use('/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).render('error', { judul: '404 - Tidak Ditemukan', pesan: 'Halaman yang dicari tidak ada.' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { judul: '500 - Kesalahan Server', pesan: 'Terjadi kesalahan pada server.' });
});
module.exports = app;
