const router = require('express').Router();
const protect = require('../middleware/auth');
const c = require('../controllers/libraryController');

router.use(protect);
router.get('/', c.list);
router.get('/:slug', c.get);

module.exports = router;
