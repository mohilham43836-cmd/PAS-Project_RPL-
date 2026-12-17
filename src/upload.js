// Validasi dan penyimpanan berkas unggahan (FR-03, NFR-03).
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const MAKS_BYTE = 2 * 1024 * 1024; // 2 MB
const EKSTENSI = ['.pdf', '.jpg', '.jpeg', '.png'];
const MIME = ['application/pdf', 'image/jpeg', 'image/png'];

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase()),
});
const fileFilter = (req, file, cb) => {
  const ok = EKSTENSI.includes(path.extname(file.originalname).toLowerCase()) && MIME.includes(file.mimetype);
  if (!ok) { const e = new Error('FORMAT'); e.code = 'FORMAT'; return cb(e); }
  cb(null, true);
};
// multer menolak berkas yang mencapai batas; +1 agar berkas tepat 2 MB masih diterima
const upload = multer({ storage, fileFilter, limits: { fileSize: MAKS_BYTE + 1 } });

function pesanGalat(err) {
  if (err.code === 'LIMIT_FILE_SIZE') return 'Ukuran berkas melebihi batas 2 MB.';
  if (err.code === 'FORMAT') return 'Format berkas tidak didukung. Gunakan PDF, JPG, atau PNG.';
  return 'Unggahan gagal: ' + err.message;
}
function hapusFile(files) {
  (files || []).forEach(f => fs.unlink(f.path, () => {}));
}
module.exports = { upload, pesanGalat, hapusFile, UPLOAD_DIR };
