// Aturan alur status permohonan (service layer) - FR-05, NFR-04.
const STATUS = ['Diajukan', 'Diperiksa', 'Perlu Revisi', 'Diproses', 'Selesai', 'Ditolak'];

// Transisi yang boleh dilakukan PETUGAS.
const TRANSISI_PETUGAS = {
  'Diajukan': ['Diperiksa'],
  'Diperiksa': ['Perlu Revisi', 'Diproses', 'Ditolak'],
  'Diproses': ['Selesai', 'Ditolak'],
  'Perlu Revisi': [],
  'Selesai': [],
  'Ditolak': [],
};
// Status yang wajib disertai catatan/alasan.
const WAJIB_CATATAN = ['Perlu Revisi', 'Ditolak'];

function bolehPindah(dari, ke) {
  return (TRANSISI_PETUGAS[dari] || []).includes(ke);
}
function pilihanPetugas(dari) {
  return TRANSISI_PETUGAS[dari] || [];
}
module.exports = { STATUS, WAJIB_CATATAN, bolehPindah, pilihanPetugas };
