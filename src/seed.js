// Data contoh (fiktif). Jalankan: npm run seed
const bcrypt = require('bcryptjs');
const db = require('./db');

function seed() {
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c > 0) return false;
  const u = db.prepare('INSERT INTO users (nama,email,password_hash,role) VALUES (?,?,?,?)');
  u.run('Administrator', 'admin@contoh.id', bcrypt.hashSync('admin123', 10), 'admin');
  u.run('Petugas Pelayanan', 'petugas@contoh.id', bcrypt.hashSync('petugas123', 10), 'petugas');
  u.run('Pemohon Contoh', 'pemohon@contoh.id', bcrypt.hashSync('pemohon123', 10), 'pemohon');

  const j = db.prepare('INSERT INTO jenis_dokumen (nama,deskripsi) VALUES (?,?)');
  const p = db.prepare('INSERT INTO persyaratan (jenis_dokumen_id,nama,wajib) VALUES (?,?,?)');
  let id = j.run('Surat Keterangan Domisili', 'Keterangan tempat tinggal pemohon').lastInsertRowid;
  p.run(id, 'Fotokopi KTP', 1); p.run(id, 'Fotokopi Kartu Keluarga', 1); p.run(id, 'Surat Pengantar RT/RW', 1);
  id = j.run('Surat Keterangan Usaha', 'Keterangan kepemilikan usaha kecil').lastInsertRowid;
  p.run(id, 'Fotokopi KTP', 1); p.run(id, 'Foto Lokasi Usaha', 1); p.run(id, 'Surat Pengantar RT/RW', 0);
  id = j.run('Surat Pengantar', 'Surat pengantar keperluan administrasi').lastInsertRowid;
  p.run(id, 'Fotokopi KTP', 1);
  return true;
}
module.exports = seed;
if (require.main === module) console.log(seed() ? 'Data contoh dibuat.' : 'Data sudah ada, seed dilewati.');
