const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { isUsernameValid, normalizeUsername, EMAIL_RE } = require('./validators');

/* Makes sure an administrator exists, using ADMIN_* variables from server/.env:
 *   ADMIN_EMAIL, ADMIN_PASSWORD (min 8 chars), optional ADMIN_USERNAME (default "admin"), ADMIN_NAME.
 * - If no account has that email, it is created as an admin.
 * - If it exists, it is promoted to admin (its password is NOT changed).
 * The password is only used when creating the account; change it later in Settings.
 */
module.exports = async function ensureAdmin() {
  const email = String(process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email && !password) {
    if (!(await User.exists({ isAdmin: true }))) {
      console.warn('[admin] No administrator exists. Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env to create one.');
    }
    return;
  }
  if (!EMAIL_RE.test(email) || password.length < 8) {
    console.warn('[admin] ADMIN_EMAIL must be a valid email and ADMIN_PASSWORD at least 8 characters. Admin not created.');
    return;
  }

  const existing = await User.findOne({ email });
  if (existing) {
    if (!existing.isAdmin) {
      existing.isAdmin = true;
      await existing.save();
      console.log(`[admin] ${email} promoted to administrator.`);
    }
    return;
  }

  const username = normalizeUsername(process.env.ADMIN_USERNAME || 'admin');
  if (!isUsernameValid(username)) {
    console.warn('[admin] ADMIN_USERNAME is not a valid username (4-20 letters, numbers, dot, underscore). Admin not created.');
    return;
  }
  if (await User.exists({ username })) {
    console.warn(`[admin] Username "${username}" is already taken by another account. Set a different ADMIN_USERNAME.`);
    return;
  }
  await User.create({
    name: process.env.ADMIN_NAME || 'CareSync Admin',
    username,
    email,
    password: await bcrypt.hash(password, 10),
    role: 'patient',
    isAdmin: true,
  });
  console.log(`[admin] Administrator created: ${email} (username "${username}").`);
};
