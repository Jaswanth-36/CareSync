const router = require('express').Router();
const protect = require('../middleware/auth');
const requireAdmin = require('../middleware/admin');
const c = require('../controllers/adminController');

router.use(protect, requireAdmin);
router.get('/stats', c.stats);
router.get('/users', c.listUsers);
router.get('/users/:id', c.getUser);
router.patch('/users/:id', c.updateUser);
router.post('/users/:id/reset-link', c.sendResetLink);
router.delete('/users/:id', c.deleteUser);
router.get('/logs', c.logs);

module.exports = router;
