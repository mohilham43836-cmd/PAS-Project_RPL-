// Pengujian otomatis; setiap test diberi label TC-xx agar selaras dengan Tabel Kasus Uji di laporan.
const os = require('os'), path = require('path'), fs = require('fs');
process.env.DB_PATH = ':memory:';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'upl-'));
const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const db = require('../src/db');

let server, base;
test.before(() => new Promise(r => { server = app.listen(0, () => { base = 'http://127.0.0.1:' + server.address().port; r(); }); }));
test.after(() => server.close());

class Klien {
  constructor() { this.cookie = ''; }
  async req(method, url, body) {
    const opt = { method, redirect: 'manual', headers: { cookie: this.cookie } };
    if (body instanceof FormData) opt.body = body;
    else if (body) { opt.body = new URLSearchParams(body); }
    const r = await fetch(base + url, opt);
    const sc = r.headers.getSetCookie?.() || [];
    if (sc.length) this.cookie = sc.map(c => c.split(';')[0]).join('; ');
    return { status: r.status, loc: r.headers.get('location'), text: await r.text() };
  }
  get(u) { return this.req('GET', u); }
  post(u, b) { return this.req('POST', u, b); }
  async login(email, password) { return this.post('/login', { email, password }); }
}
const berkas = (nbyte, nama = 'ktp.pdf', mime = 'application/pdf') => new Blob([Buffer.alloc(nbyte, 1)], { type: mime });
function formAjukan(jenisId, files) {
  const f = new FormData(); f.append('jenis_id', String(jenisId)); f.append('keperluan', 'Uji');
  for (const [k, blob, nama] of files) f.append(k, blob, nama);
  return f;
}
const idJenis = (nama) => db.prepare('SELECT id FROM jenis_dokumen WHERE nama=?').get(nama).id;
const idSyarat = (jid, nama) => db.prepare('SELECT id FROM persyaratan WHERE jenis_dokumen_id=? AND nama=?').get(jid, nama).id;

const pemohon = new Klien(), petugas = new Klien(), admin = new Klien();
let pid, tiket;

test('TC-01 FR-01: login pemohon valid masuk ke dashboard', async () => {
  const r = await pemohon.login('pemohon@contoh.id', 'pemohon123');
  assert.equal(r.status, 302); assert.equal(r.loc, '/');
  const h = await pemohon.get('/');
  assert.equal(h.status, 200); assert.match(h.text, /Daftar Permohonan/);
  await petugas.login('petugas@contoh.id', 'petugas123');
  await admin.login('admin@contoh.id', 'admin123');
});

test('TC-02 FR-01/NFR-03: kata sandi salah ditolak & kata sandi tersimpan sebagai hash', async () => {
  const k = new Klien();
  const r = await k.login('pemohon@contoh.id', 'salah');
  assert.equal(r.status, 401); assert.match(r.text, /Email atau kata sandi salah/);
  const hash = db.prepare("SELECT password_hash h FROM users WHERE email='pemohon@contoh.id'").get().h;
  assert.notEqual(hash, 'pemohon123'); assert.match(hash, /^\$2[aby]\$/);
});

test('TC-03 FR-02: pengajuan lengkap membuat tiket dan status Diajukan', async () => {
  const j = idJenis('Surat Pengantar'); const s = idSyarat(j, 'Fotokopi KTP');
  const r = await pemohon.req('POST', '/ajukan', formAjukan(j, [['berkas_' + s, berkas(1000), 'ktp.pdf']]));
  assert.equal(r.status, 302);
  pid = parseInt(r.loc.split('/').pop());
  const p = db.prepare('SELECT * FROM permohonan WHERE id=?').get(pid);
  tiket = p.nomor_tiket;
  assert.equal(p.status, 'Diajukan'); assert.match(tiket, /^TKT-\d{8}-\d{4}$/);
});

test('TC-04 FR-03: berkas berformat .exe ditolak', async () => {
  const j = idJenis('Surat Pengantar'); const s = idSyarat(j, 'Fotokopi KTP');
  const sebelum = db.prepare('SELECT COUNT(*) c FROM permohonan').get().c;
  const r = await pemohon.req('POST', '/ajukan', formAjukan(j, [['berkas_' + s, berkas(500, 'x', 'application/octet-stream'), 'virus.exe']]));
  assert.equal(r.status, 400); assert.match(r.text, /Format berkas tidak didukung/);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM permohonan').get().c, sebelum);
});

test('TC-05 FR-03: kondisi batas ukuran - tepat 2 MB diterima, 2,1 MB ditolak', async () => {
  const j = idJenis('Surat Pengantar'); const s = idSyarat(j, 'Fotokopi KTP');
  const ok = await pemohon.req('POST', '/ajukan', formAjukan(j, [['berkas_' + s, berkas(2 * 1024 * 1024), 'ktp.pdf']]));
  assert.equal(ok.status, 302);
  const besar = await pemohon.req('POST', '/ajukan', formAjukan(j, [['berkas_' + s, berkas(Math.round(2.1 * 1024 * 1024)), 'ktp.pdf']]));
  assert.equal(besar.status, 400); assert.match(besar.text, /melebihi batas 2 MB/);
});

test('TC-06 FR-04/FR-05: petugas memberi catatan & status Perlu Revisi; tanpa catatan ditolak', async () => {
  let r = await petugas.post(`/permohonan/${pid}/status`, { status_baru: 'Diperiksa', catatan: '' });
  assert.equal(r.status, 302);
  r = await petugas.post(`/permohonan/${pid}/status`, { status_baru: 'Perlu Revisi', catatan: '' });
  assert.equal(db.prepare('SELECT status FROM permohonan WHERE id=?').get(pid).status, 'Diperiksa', 'tanpa catatan tidak boleh berubah');
  await petugas.post(`/permohonan/${pid}/status`, { status_baru: 'Perlu Revisi', catatan: 'KTP buram' });
  assert.equal(db.prepare('SELECT status FROM permohonan WHERE id=?').get(pid).status, 'Perlu Revisi');
  const rw = db.prepare("SELECT catatan FROM riwayat_status WHERE permohonan_id=? AND status_baru='Perlu Revisi'").get(pid);
  assert.equal(rw.catatan, 'KTP buram');
});

test('TC-07 FR-08: unggah ulang menambah versi dan status kembali Diperiksa', async () => {
  const j = idJenis('Surat Pengantar'); const s = idSyarat(j, 'Fotokopi KTP');
  const f = new FormData(); f.append('berkas_' + s, berkas(800), 'ktp-baru.pdf');
  const r = await pemohon.req('POST', `/permohonan/${pid}/unggah-ulang`, f);
  assert.equal(r.status, 302);
  assert.equal(db.prepare('SELECT status FROM permohonan WHERE id=?').get(pid).status, 'Diperiksa');
  assert.equal(db.prepare('SELECT MAX(versi) m FROM berkas WHERE permohonan_id=?').get(pid).m, 2);
});

test('TC-08 FR-05: transisi tidak valid (Diajukan -> Selesai) ditolak', async () => {
  const j = idJenis('Surat Pengantar'); const s = idSyarat(j, 'Fotokopi KTP');
  const r0 = await pemohon.req('POST', '/ajukan', formAjukan(j, [['berkas_' + s, berkas(500), 'ktp.pdf']]));
  const id2 = parseInt(r0.loc.split('/').pop());
  await petugas.post(`/permohonan/${id2}/status`, { status_baru: 'Selesai', catatan: '' });
  assert.equal(db.prepare('SELECT status FROM permohonan WHERE id=?').get(id2).status, 'Diajukan');
});

test('TC-09 FR-06/FR-07/NFR-04: riwayat berurutan dan notifikasi tampil', async () => {
  const d = await pemohon.get('/permohonan/' + pid);
  assert.equal(d.status, 200);
  for (const st of ['Diajukan', 'Diperiksa', 'Perlu Revisi']) assert.ok(d.text.includes(st));
  const riw = db.prepare('SELECT status_baru FROM riwayat_status WHERE permohonan_id=? ORDER BY id').all(pid).map(x => x.status_baru);
  assert.deepEqual(riw, ['Diajukan', 'Diperiksa', 'Perlu Revisi', 'Diperiksa']);
  const n = await pemohon.get('/notifikasi');
  assert.match(n.text, new RegExp(tiket));
  assert.match(n.text, /berubah menjadi/);
});

test('TC-10 NFR-02: pemohon tidak dapat membuka halaman petugas/admin (403)', async () => {
  assert.equal((await pemohon.get('/rekap')).status, 403);
  assert.equal((await pemohon.get('/admin/jenis')).status, 403);
  assert.equal((await pemohon.post(`/permohonan/${pid}/status`, { status_baru: 'Diproses' })).status, 403);
  const tanpaLogin = await new Klien().get('/rekap');
  assert.equal(tanpaLogin.status, 302);
});

test('TC-11 FR-09: rekap sesuai data', async () => {
  const total = db.prepare('SELECT COUNT(*) c FROM permohonan').get().c;
  const r = await petugas.get('/rekap');
  assert.equal(r.status, 200); assert.match(r.text, new RegExp(`Total permohonan: ${total}`));
  const kosong = await petugas.get('/rekap?dari=2001-01-01&sampai=2001-01-02');
  assert.match(kosong.text, /Total permohonan: 0/);
});

test('TC-12 FR-10: admin menambah jenis dokumen dan muncul di form pengajuan', async () => {
  await admin.post('/admin/jenis', { nama: 'Surat Uji Baru', deskripsi: 'x' });
  const jid = idJenis('Surat Uji Baru');
  await admin.post(`/admin/jenis/${jid}/persyaratan`, { nama: 'Berkas A', wajib: 'on' });
  const f = await pemohon.get('/ajukan');
  assert.match(f.text, /Surat Uji Baru/); assert.match(f.text, /Berkas A/);
});

test('TC-13 NFR-01: daftar permohonan 500 data dimuat rata-rata <= 3 detik', async () => {
  const uid = db.prepare("SELECT id FROM users WHERE email='pemohon@contoh.id'").get().id;
  const jid = idJenis('Surat Pengantar');
  const ins = db.prepare('INSERT INTO permohonan (nomor_tiket,pemohon_id,jenis_dokumen_id,status,dibuat_pada,diperbarui_pada) VALUES (?,?,?,?,?,?)');
  db.transaction(() => { for (let i = 0; i < 500; i++) { const t = new Date().toISOString(); ins.run('TKT-PERF-' + i, uid, jid, 'Diajukan', t, t); } })();
  const w = [];
  for (let i = 0; i < 3; i++) { const t0 = performance.now(); const r = await petugas.get('/'); w.push(performance.now() - t0); assert.equal(r.status, 200); }
  const rata = w.reduce((a, b) => a + b, 0) / w.length;
  console.log(`  rata-rata waktu muat: ${rata.toFixed(0)} ms`);
  assert.ok(rata <= 3000);
});

test('Tambahan: pemohon lain tidak dapat melihat permohonan milik orang lain', async () => {
  const lain = new Klien();
  await lain.post('/register', { nama: 'Orang Lain', email: 'lain@contoh.id', password: 'rahasia1' });
  await lain.login('lain@contoh.id', 'rahasia1');
  assert.equal((await lain.get('/permohonan/' + pid)).status, 403);
  const b = db.prepare('SELECT id FROM berkas WHERE permohonan_id=?').get(pid);
  assert.equal((await lain.get('/berkas/' + b.id)).status, 403);
});
