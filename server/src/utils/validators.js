// Single source of truth for input rules (mirrored in client/src/utils/validators.js).
const USERNAME_MIN = 4; // "more than 3 characters"
const USERNAME_MAX = 20;
const USERNAME_RE = new RegExp(`^[a-z0-9_.]{${USERNAME_MIN},${USERNAME_MAX}}$`);
const USERNAME_MSG = `Username must be ${USERNAME_MIN}-${USERNAME_MAX} characters (more than 3) using letters, numbers, dot or underscore`;

// Full name: at least 3 letters (any language), letters / spaces / . ' - only, max 60 characters.
const NAME_MIN = 3;
const NAME_MAX = 60;
const NAME_MSG = `Name must have at least ${NAME_MIN} letters (letters, spaces, dot, apostrophe or hyphen only)`;
const nameLetters = (v) => (String(v || '').match(/[\p{L}\p{M}]/gu) || []).length;
const isNameValid = (v) => {
  const t = String(v || '').trim();
  return t.length <= NAME_MAX && nameLetters(t) >= NAME_MIN && /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(t);
};

const PASSWORD_MIN = 6;
const PASSWORD_MAX = 72; // bcrypt ignores everything after 72 bytes
const PASSWORD_MSG = `Password must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters`;

const PHONE_RE = /^[0-9+()\-\s]{0,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const normalizeUsername = (v) => String(v || '').toLowerCase().trim();
const isUsernameValid = (v) => USERNAME_RE.test(normalizeUsername(v));
const isPasswordValid = (v) => typeof v === 'string' && v.length >= PASSWORD_MIN && v.length <= PASSWORD_MAX;

module.exports = {
  NAME_MIN, NAME_MAX, NAME_MSG, isNameValid,
  USERNAME_MIN, USERNAME_MAX, USERNAME_RE, USERNAME_MSG,
  PASSWORD_MIN, PASSWORD_MAX, PASSWORD_MSG,
  PHONE_RE, EMAIL_RE, BLOOD_GROUPS,
  normalizeUsername, isUsernameValid, isPasswordValid,
};
