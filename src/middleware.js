// Autentikasi dan pemeriksaan peran (NFR-02).
const db = require('./db');

function muatUser(req, res, next) {
  res.locals.user = null;
  res.locals.belumDibaca = 0;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  if (req.session.userId) {
    const u = db.prepare('SELECT id,nama,email,role,aktif FROM users WHERE id=?').get(req.session.userId);
    if (u && u.aktif) {
      req.user = u; res.locals.user = u;
      res.locals.belumDibaca = db.prepare('SELECT COUNT(*) c FROM notifikasi WHERE user_id=? AND dibaca=0').get(u.id).c;
    } else {
      req.session.userId = null;
    }
  }
  next();
}
function wajibLogin(req, res, next) {
  if (!req.user) return res.redirect('/login');
  next();
}
const wajibPeran = (...peran) => (req, res, next) => {
  if (!req.user) return res.redirect('/login');
  if (!peran.includes(req.user.role)) {
    return res.status(403).render('error', { judul: '403 - Akses Ditolak', pesan: 'Anda tidak berwenang mengakses halaman ini.' });
  }
  next();
};
const flash = (req, tipe, pesan) => { req.session.flash = { tipe, pesan }; };

module.exports = { muatUser, wajibLogin, wajibPeran, flash };
