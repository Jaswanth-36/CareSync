const router = require('express').Router();
const protect = require('../middleware/auth');
const c = require('../controllers/notificationController');

router.use(protect);
router.get('/', c.list);
router.get('/unread-count', c.unreadCount);
router.patch('/read-all', c.readAll);

router.delete('/', c.remove);

module.exports = router;
