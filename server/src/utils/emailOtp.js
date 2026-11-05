const crypto = require('crypto');
const { sendVerificationOtp } = require('./emails');
const { isConfigured } = require('./mailer');

const OTP_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;

const hash = (otp) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(String(otp)).digest('hex');

// True when no SMTP is configured and we are not in production: the code is also returned to the browser
// so sign-up can be tested on a laptop without email.
exports.devOtpAllowed = () => !isConfigured() && process.env.NODE_ENV !== 'production';

exports.secondsUntilResend = (user) => {
  if (!user.emailOtpSentAt) return 0;
  return Math.max(0, Math.ceil((user.emailOtpSentAt.getTime() + RESEND_SECONDS * 1000 - Date.now()) / 1000));
};

// Creates a 6-digit code, stores only its hash, emails it. Returns the code (for dev mode only).
exports.issueOtp = async (user) => {
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  user.emailOtpHash = hash(otp);
  user.emailOtpExpires = new Date(Date.now() + OTP_MINUTES * 60 * 1000);
  user.emailOtpAttempts = 0;
  user.emailOtpSentAt = new Date();
  await user.save();
  await sendVerificationOtp(user, otp, OTP_MINUTES); // throws if SMTP delivery fails
  return otp;
};

// Returns 'ok' | 'expired' | 'locked' | 'wrong'. Saves attempt counts / clears the code on success.
exports.checkOtp = async (user, otp) => {
  if (!user.emailOtpHash || !user.emailOtpExpires || user.emailOtpExpires.getTime() < Date.now()) return 'expired';
  if ((user.emailOtpAttempts || 0) >= MAX_ATTEMPTS) return 'locked';
  const a = Buffer.from(hash(String(otp).trim()));
  const b = Buffer.from(user.emailOtpHash);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    user.emailVerified = true;
    user.emailOtpHash = undefined;
    user.emailOtpExpires = undefined;
    user.emailOtpAttempts = undefined;
    user.emailOtpSentAt = undefined;
    await user.save();
    return 'ok';
  }
  user.emailOtpAttempts = (user.emailOtpAttempts || 0) + 1;
  await user.save();
  return 'wrong';
};

exports.OTP_MINUTES = OTP_MINUTES;
