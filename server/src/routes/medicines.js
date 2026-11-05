const router = require('express').Router();
const protect = require('../middleware/auth');
const c = require('../controllers/medicineController');

router.use(protect);
router.get('/', c.list);
router.post('/', c.create);
router.get('/stats', c.stats);
router.get('/report', c.report);
router.get('/history', c.history);
router.delete('/history', c.deleteHistory);
router.delete('/:id', c.remove);
router.patch('/:id/refill', c.refill);
router.post('/:id/dose', c.logDose);

module.exports = router;
