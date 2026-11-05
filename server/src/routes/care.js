const router = require('express').Router();
const protect = require('../middleware/auth');
const { lookupLimiter } = require('../middleware/rateLimit');
const c = require('../controllers/careController');

router.use(protect);
router.get('/', c.overview);
router.get('/lookup', lookupLimiter, c.lookup);
router.post('/invite', lookupLimiter, c.invite);
router.get('/patients/:patientId', c.patientSummary);
router.post('/patients/:patientId/nudge', c.nudge);
router.post('/:id/respond', c.respond);
router.patch('/:id/permissions', c.updatePermissions);
router.delete('/:id', c.remove);

module.exports = router;
