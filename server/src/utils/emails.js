const { sendMail, sendMailSafe } = require('./mailer');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();

const layout = (title, body) => `<!doctype html><html><body style="margin:0;background:#f2f6f8;font-family:Arial,Helvetica,sans-serif;color:#1c2b33">
<div style="max-width:520px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e1e8ec">
<div style="background:#0f8a8a;color:#fff;padding:16px 24px;font-size:20px;font-weight:bold">CareSync</div>
<div style="padding:24px"><h2 style="margin:0 0 12px;font-size:18px">${esc(title)}</h2>${body}</div>
<div style="padding:14px 24px;font-size:12px;color:#7a8a93;background:#f8fafb">This is an automatic message from CareSync. Please do not reply.</div>
</div></body></html>`;

// ---- 1. Email verification OTP (sign-up / unverified login) ----
exports.sendVerificationOtp = (user, otp, minutes) =>
  sendMail({
    to: user.email,
    subject: `${otp} is your CareSync verification code`,
    text: `Hi ${user.name}, your CareSync verification code is ${otp}. It expires in ${minutes} minutes. If you did not create this account, ignore this email.`,
    html: layout('Verify your email', `<p>Hi ${esc(user.name)},</p><p>Use this code to finish creating your CareSync account:</p>
<p style="font-size:32px;letter-spacing:8px;font-weight:bold;background:#eef6f6;padding:14px;text-align:center;border-radius:8px">${esc(otp)}</p>
<p>The code expires in ${minutes} minutes. If you did not sign up, you can ignore this email.</p>`),
  });

// ---- 2. Welcome (after verification) ----
exports.sendWelcome = (user) =>
  sendMailSafe({
    to: user.email,
    subject: 'Welcome to CareSync',
    text: `Welcome ${user.name}! Your email is verified and your account is ready: ${clientUrl()}`,
    html: layout('Welcome to CareSync', `<p>Hi ${esc(user.name)}, your email is verified and your account is ready.</p><p><a href="${esc(clientUrl())}">Open CareSync</a></p>`),
  });

// ---- 3. Password reset link (used by utils/passwordReset.js) ----
exports.sendPasswordReset = (user, link) =>
  sendMail({
    to: user.email,
    subject: 'CareSync - reset your password',
    text: `Reset your password (valid for 1 hour): ${link}`,
    html: layout('Reset your password', `<p>Hi ${esc(user.name)},</p><p><a href="${esc(link)}" style="display:inline-block;background:#0f8a8a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Reset password</a></p>
<p>The link is valid for 1 hour. If you did not ask for this, you can ignore this email.</p>`),
  });

// ---- 4. Password changed ----
exports.sendPasswordChanged = (user) =>
  sendMailSafe({
    to: user.email,
    subject: 'CareSync - your password was changed',
    text: 'Your CareSync password was just changed. If this was not you, reset it immediately.',
    html: layout('Password changed', `<p>Hi ${esc(user.name)}, your CareSync password was just changed.</p><p>If this was not you, <a href="${esc(clientUrl())}/forgot-password">reset it now</a>.</p>`),
  });

// ---- 5. Account deactivated ----
exports.sendDeactivated = (user) =>
  sendMailSafe({
    to: user.email,
    subject: 'CareSync - your account was deactivated',
    text: 'Your CareSync account is deactivated. Log in again any time to reactivate it.',
    html: layout('Account deactivated', `<p>Hi ${esc(user.name)}, your account has been deactivated. Your data is kept safe.</p><p>Log in again any time to reactivate it.</p>`),
  });

// ---- 6. Account deleted ----
exports.sendDeleted = (user, byAdmin = false) =>
  sendMailSafe({
    to: user.email,
    subject: 'CareSync - your account was deleted',
    text: `Your CareSync account and all its data were permanently deleted${byAdmin ? ' by an administrator' : ''}.`,
    html: layout('Account deleted', `<p>Hi ${esc(user.name)}, your CareSync account and all of its data were permanently deleted${byAdmin ? ' by an administrator' : ''}.</p><p>If you did not expect this, contact the CareSync administrator.</p>`),
  });

// ---- 7. Low stock ----
exports.sendLowStock = (user, med) =>
  sendMailSafe({
    to: user.email,
    subject: `CareSync - ${med.name} is running low`,
    text: `${med.name} (${med.dosage}) is running low: only ${med.stockCount} left. Time to refill.`,
    html: layout('Medicine running low', `<p>Hi ${esc(user.name)},</p><p><b>${esc(med.name)}</b> (${esc(med.dosage)}) is running low - only <b>${esc(med.stockCount)}</b> left.</p><p>Time to refill. <a href="${esc(clientUrl())}/medicines">Open medicines</a></p>`),
  });
