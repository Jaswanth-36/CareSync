const router = require('express').Router();
const protect = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const c = require('../controllers/authController');

router.post('/register', authLimiter, c.register);
router.post('/verify-email', authLimiter, c.verifyEmail);
router.post('/resend-otp', authLimiter, c.resendOtp);
router.post('/login', authLimiter, c.login);
router.post('/forgot-password', authLimiter, c.forgotPassword);
router.post('/reset-password/:token', authLimiter, c.resetPassword);
router.get('/me', protect, c.me);
router.get('/export', protect, c.exportData);
router.patch('/change-password', protect, authLimiter, c.changePassword);
router.patch('/deactivate', protect, c.deactivate);
router.delete('/account', protect, c.deleteAccount);

module.exports = router;
