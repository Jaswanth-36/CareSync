const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const Medicine = require('../models/Medicine');
const DoseLog = require('../models/DoseLog');
const CareLink = require('../models/CareLink');
const { issueResetLink, devLinksAllowed } = require('../utils/passwordReset');
const { deleteUserAndData } = require('../utils/accountData');
const { issueOtp, checkOtp, secondsUntilResend, devOtpAllowed } = require('../utils/emailOtp');
const emails = require('../utils/emails');
const { httpError } = require('../middleware/error');
const { authUser } = require('../utils/serialize');
const { NAME_MSG, isNameValid, USERNAME_MSG, PASSWORD_MSG, EMAIL_RE, normalizeUsername, isUsernameValid, isPasswordValid } = require('../utils/validators');

const ROLES = ['patient', 'caregiver', 'clinician'];
const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

exports.register = async (req, res) => {
  const { name, username, email, password, role } = req.body || {};
  if (!name || !username || !email || !password) throw httpError(400, 'All fields are required');
  if (!isNameValid(name)) throw httpError(400, NAME_MSG);
  if (!isPasswordValid(password)) throw httpError(400, PASSWORD_MSG);

  const uname = normalizeUsername(username);
  if (!isUsernameValid(uname)) throw httpError(400, USERNAME_MSG);
  const mail = String(email).toLowerCase().trim();
  if (!EMAIL_RE.test(mail)) throw httpError(400, 'Enter a valid email address');

  const exists = await User.findOne({ $or: [{ email: mail }, { username: uname }] }).select('+emailOtpSentAt');
  if (exists) {
    // Same email, sign-up never finished: let the person continue instead of being locked out.
    if (exists.emailVerified === false && exists.email === mail && exists.username === uname) {
      exists.password = await bcrypt.hash(password, 10);
      exists.name = String(name).trim();
      exists.role = ROLES.includes(role) ? role : 'patient';
      const wait = secondsUntilResend(exists);
      if (wait > 0) throw httpError(429, `A code was just sent. Please wait ${wait} seconds, or check your inbox and spam folder.`);
      return sendSignupOtp(res, exists, 200);
    }
    throw httpError(409, 'Email or username is already in use');
  }

  const user = await User.create({
    name: String(name).trim(),
    username: uname,
    email: mail,
    role: ROLES.includes(role) ? role : 'patient',
    password: await bcrypt.hash(password, 10),
    emailVerified: false,
  });
  await sendSignupOtp(res, user, 201);
};

// Emails a fresh OTP and answers with "verification needed". No login token is issued until the code is entered.
async function sendSignupOtp(res, user, status) {
  const out = { needsVerification: true, email: user.email, message: `We sent a 6-digit code to ${user.email}.` };
  try {
    const otp = await issueOtp(user);
    if (devOtpAllowed()) out.devOtp = otp;
  } catch {
    out.emailFailed = true;
    out.message = 'Your account was created, but we could not send the verification email. Tap "Resend code" to try again.';
  }
  res.status(status).json(out);
}

// POST /auth/verify-email  { email, otp }  -> logs the person in
exports.verifyEmail = async (req, res) => {
  const mail = String((req.body && req.body.email) || '').toLowerCase().trim();
  const otp = String((req.body && req.body.otp) || '').trim();
  if (!mail || !/^\d{6}$/.test(otp)) throw httpError(400, 'Enter the 6-digit code');

  const user = await User.findOne({ email: mail }).select('+emailOtpHash +emailOtpExpires +emailOtpAttempts +emailOtpSentAt');
  if (!user || user.emailVerified !== false) throw httpError(400, 'That code is not valid. Request a new one.');

  const result = await checkOtp(user, otp);
  if (result === 'expired') throw httpError(400, 'This code has expired. Tap "Resend code".');
  if (result === 'locked') throw httpError(429, 'Too many wrong attempts. Tap "Resend code" to get a new one.');
  if (result === 'wrong') throw httpError(400, 'Incorrect code. Please check and try again.');

  user.lastLoginAt = new Date();
  await user.save();
  emails.sendWelcome(user);
  res.json({ token: signToken(user._id), user: authUser(user) });
};

// POST /auth/resend-otp  { email }  - same answer whether or not the account exists
exports.resendOtp = async (req, res) => {
  const mail = String((req.body && req.body.email) || '').toLowerCase().trim();
  if (!mail) throw httpError(400, 'Email is required');
  const out = { message: 'If this email is waiting for verification, a new code has been sent.' };

  const user = await User.findOne({ email: mail }).select('+emailOtpSentAt');
  if (user && user.emailVerified === false) {
    const wait = secondsUntilResend(user);
    if (wait > 0) throw httpError(429, `Please wait ${wait} seconds before requesting another code.`);
    try {
      const otp = await issueOtp(user);
      if (devOtpAllowed()) out.devOtp = otp;
    } catch {
      throw httpError(502, 'We could not send the email right now. Please try again in a minute.');
    }
  }
  res.json(out);
};

exports.login = async (req, res) => {
  const { identifier, password, reactivate } = req.body || {};
  if (!identifier || !password) throw httpError(400, 'Email/username and password are required');

  const id = String(identifier).toLowerCase().trim();
  const user = await User.findOne({ $or: [{ email: id }, { username: id }] }).select('+password');
  if (!user || !(await bcrypt.compare(String(password), user.password))) {
    throw httpError(400, 'Invalid credentials');
  }

  // Checked only after the password is right, so this cannot be used to discover accounts.
  if (user.emailVerified === false) {
    const info = { unverified: true, email: user.email, message: 'Please verify your email to continue. We sent you a new code.' };
    const u2 = await User.findById(user._id).select('+emailOtpSentAt');
    if (secondsUntilResend(u2) === 0) {
      try {
        const otp = await issueOtp(u2);
        if (devOtpAllowed()) info.devOtp = otp;
      } catch { info.emailFailed = true; }
    }
    return res.status(403).json(info);
  }
  if (user.suspended) {
    return res.status(403).json({ suspended: true, message: 'This account has been suspended. Please contact the administrator.' });
  }
  if (user.isActive === false) {
    if (!reactivate) return res.status(403).json({ deactivated: true, message: 'This account is deactivated.' });
    user.isActive = true;
  }
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user._id), user: authUser(user) });
};

exports.me = (req, res) => res.json({ user: authUser(req.user) });

// Accepts an email OR a username, and always answers the same way so accounts cannot be discovered.
exports.forgotPassword = async (req, res) => {
  const raw = (req.body && (req.body.identifier || req.body.email)) || '';
  const id = String(raw).toLowerCase().trim();
  if (!id) throw httpError(400, 'Enter your email or username');

  const out = { message: 'If that account exists, a reset link has been sent to its email address.' };
  const user = await User.findOne({ $or: [{ email: id }, { username: id }] });
  if (user && !user.suspended) {
    try {
      const link = await issueResetLink(user);
      // Local development without SMTP: hand the link back so the flow can be completed on screen.
      if (devLinksAllowed()) out.devResetLink = link;
    } catch {
      // Delivery failure is already logged by the mailer. The answer stays identical so accounts cannot be discovered.
    }
  }
  res.json(out);
};

exports.resetPassword = async (req, res) => {
  const password = req.body && req.body.password;
  if (!isPasswordValid(password)) throw httpError(400, PASSWORD_MSG);

  const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const user = await User.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: Date.now() },
  }).select('+resetPasswordToken +resetPasswordExpires');
  if (!user) throw httpError(400, 'This reset link is invalid or has expired. Request a new one.');

  user.password = await bcrypt.hash(password, 10);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
  emails.sendPasswordChanged(user);
  res.json({ message: 'Password updated. You can sign in now.' });
};

// Logged-in password change.
exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) throw httpError(400, 'Enter your current and new password');
  if (!isPasswordValid(newPassword)) throw httpError(400, PASSWORD_MSG);
  if (currentPassword === newPassword) throw httpError(400, 'Choose a password different from your current one');

  const user = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(String(currentPassword), user.password))) throw httpError(400, 'Current password is incorrect');
  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();
  emails.sendPasswordChanged(user);
  res.json({ message: 'Password changed' });
};

const verifyPassword = async (req) => {
  const password = req.body && req.body.password;
  if (!password) throw httpError(400, 'Password is required to confirm');
  const user = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(String(password), user.password))) throw httpError(400, 'Incorrect password');
  return user;
};

exports.deactivate = async (req, res) => {
  const user = await verifyPassword(req);
  user.isActive = false;
  await user.save();
  emails.sendDeactivated(user);
  res.json({ message: 'Account deactivated. Sign in again any time to reactivate it.' });
};

exports.deleteAccount = async (req, res) => {
  const user = await verifyPassword(req);
  if (user.isAdmin && (await User.countDocuments({ isAdmin: true, _id: { $ne: user._id } })) === 0) {
    throw httpError(400, 'You are the only administrator. Make someone else an administrator before deleting this account.');
  }
  const copy = { name: user.name, email: user.email };
  await deleteUserAndData(user._id);
  emails.sendDeleted(copy);
  res.json({ message: 'Account and all data permanently deleted' });
};

// Download everything CareSync holds about you (data portability).
exports.exportData = async (req, res) => {
  const id = req.user._id;
  const [medicines, doses, links] = await Promise.all([
    Medicine.find({ user: id }).lean(),
    DoseLog.find({ user: id }).sort({ timestamp: -1 }).lean(),
    CareLink.find({ $or: [{ patient: id }, { member: id }] }).populate('patient member', 'name username').lean(),
  ]);
  res.setHeader('Content-Disposition', 'attachment; filename="caresync-export.json"');
  res.json({ exportedAt: new Date(), account: authUser(req.user), medicines, doses, careConnections: links });
};
