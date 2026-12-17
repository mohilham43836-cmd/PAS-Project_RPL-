const router = require('express').Router();
const { wajibPeran } = require('../middleware');
const { rekap } = require('../services');

// Rekap permohonan per periode (FR-09)
router.get('/rekap', wajibPeran('petugas', 'admin'), (req, res) => {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const dari = re.test(req.query.dari || '') ? req.query.dari : '';
  const sampai = re.test(req.query.sampai || '') ? req.query.sampai : '';
  res.render('rekap', { dari, sampai, hasil: rekap(dari, sampai) });
});
module.exports = router;
