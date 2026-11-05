const crypto = require('crypto');
const { sendPasswordReset } = require('./emails');
const { isConfigured } = require('./mailer');

const clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();

// True when no SMTP server is configured and we are not in production: the reset link is then
// also returned to the browser so the flow is usable on a laptop without email set up.
exports.devLinksAllowed = () => !isConfigured() && process.env.NODE_ENV !== 'production';

// Creates a one-hour reset token for the user, emails the link and returns it.
exports.issueResetLink = async (user) => {
  const raw = crypto.randomBytes(32).toString('hex');
  user.resetPasswordToken = crypto.createHash('sha256').update(raw).digest('hex');
  user.resetPasswordExpires = Date.now() + 60 * 60 * 1000;
  await user.save();

  const link = `${clientUrl()}/reset-password/${raw}`;
  await sendPasswordReset(user, link); // throws if SMTP delivery fails
  return link;
};
