const router = require('express').Router();
const protect = require('../middleware/auth');
const upload = require('../middleware/upload');
const c = require('../controllers/userController');

router.use(protect);
router.patch('/me', upload.single('avatar'), c.updateMe);
router.patch('/me/health', c.updateHealth);

module.exports = router;
