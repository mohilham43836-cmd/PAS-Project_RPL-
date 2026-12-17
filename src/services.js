// Lapisan service: logika bisnis (alur status, notifikasi, tiket).
const db = require('./db');
const { bolehPindah, WAJIB_CATATAN, STATUS } = require('./workflow');

const now = () => new Date().toISOString();

function buatNomorTiket() {
  const tgl = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const n = db.prepare("SELECT COUNT(*) c FROM permohonan WHERE nomor_tiket LIKE ?").get(`TKT-${tgl}-%`).c + 1;
  return `TKT-${tgl}-${String(n).padStart(4, '0')}`;
}

function kirimNotifikasi(userId, permohonanId, pesan) {
  db.prepare('INSERT INTO notifikasi (user_id,permohonan_id,pesan,waktu) VALUES (?,?,?,?)')
    .run(userId, permohonanId, pesan, now());
}

// Mengubah status + mencatat riwayat + notifikasi dalam satu transaksi.
function ubahStatus(permohonanId, statusBaru, catatan, oleh, { sistem = false } = {}) {
  const p = db.prepare('SELECT * FROM permohonan WHERE id=?').get(permohonanId);
  if (!p) return { ok: false, pesan: 'Permohonan tidak ditemukan.' };
  if (!STATUS.includes(statusBaru)) return { ok: false, pesan: 'Status tidak dikenal.' };
  if (!sistem && !bolehPindah(p.status, statusBaru)) {
    return { ok: false, pesan: `Perubahan status dari "${p.status}" ke "${statusBaru}" tidak diizinkan.` };
  }
  catatan = (catatan || '').trim();
  if (WAJIB_CATATAN.includes(statusBaru) && !catatan) {
    return { ok: false, pesan: `Status "${statusBaru}" wajib disertai catatan/alasan.` };
  }
  db.transaction(() => {
    db.prepare('UPDATE permohonan SET status=?, diperbarui_pada=? WHERE id=?').run(statusBaru, now(), p.id);
    db.prepare('INSERT INTO riwayat_status (permohonan_id,status_lama,status_baru,catatan,diubah_oleh,waktu) VALUES (?,?,?,?,?,?)')
      .run(p.id, p.status, statusBaru, catatan, oleh, now());
    if (!sistem || p.pemohon_id !== oleh) {
      kirimNotifikasi(p.pemohon_id, p.id, `Status permohonan ${p.nomor_tiket} berubah menjadi "${statusBaru}".`);
    }
  })();
  return { ok: true };
}

function rekap(dari, sampai) {
  const a = (dari || '0000-01-01') + 'T00:00:00.000Z';
  const b = (sampai || '9999-12-31') + 'T23:59:59.999Z';
  const total = db.prepare('SELECT COUNT(*) c FROM permohonan WHERE dibuat_pada BETWEEN ? AND ?').get(a, b).c;
  const perStatus = db.prepare('SELECT status, COUNT(*) jumlah FROM permohonan WHERE dibuat_pada BETWEEN ? AND ? GROUP BY status').all(a, b);
  const perJenis = db.prepare(`SELECT j.nama, COUNT(*) jumlah FROM permohonan p JOIN jenis_dokumen j ON j.id=p.jenis_dokumen_id
    WHERE p.dibuat_pada BETWEEN ? AND ? GROUP BY j.nama ORDER BY jumlah DESC`).all(a, b);
  return { total, perStatus, perJenis };
}

module.exports = { buatNomorTiket, kirimNotifikasi, ubahStatus, rekap, now };
