// Mirrors server/src/utils/validators.js - the server is the real gatekeeper, this gives instant feedback.
export const USERNAME_MIN = 4; // "more than 3 characters"
export const USERNAME_MAX = 20;
export const USERNAME_RE = /^[A-Za-z0-9_.]+$/;
export const NAME_MIN = 3;
export const NAME_MAX = 60;
const nameLetters = (v) => (String(v || '').match(/[\p{L}\p{M}]/gu) || []).length;

// Returns an error message, or '' when the name is fine (at least 3 letters).
export function nameError(value) {
  const v = String(value || '').trim();
  if (!v) return 'Enter your name';
  if (nameLetters(v) < NAME_MIN) return `Name must have at least ${NAME_MIN} letters (you have ${nameLetters(v)})`;
  if (v.length > NAME_MAX) return `Name can be at most ${NAME_MAX} characters`;
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(v)) return 'Use only letters, spaces, dot, apostrophe or hyphen';
  return '';
}

export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 72;
export const PHONE_RE = /^[0-9+()\-\s]{0,20}$/;

// Returns an error message, or '' when the username is fine.
export function usernameError(value) {
  const v = String(value || '').trim();
  if (!v) return 'Choose a username';
  if (v.length < USERNAME_MIN) return `Username must be more than 3 characters (you have ${v.length})`;
  if (v.length > USERNAME_MAX) return `Username can be at most ${USERNAME_MAX} characters`;
  if (!USERNAME_RE.test(v)) return 'Use only letters, numbers, dot or underscore';
  return '';
}

export function passwordError(value) {
  const v = String(value || '');
  if (v.length < PASSWORD_MIN) return `Password must be at least ${PASSWORD_MIN} characters`;
  if (v.length > PASSWORD_MAX) return `Password can be at most ${PASSWORD_MAX} characters`;
  return '';
}

export const phoneError = (value) => (PHONE_RE.test(String(value || '')) ? '' : 'Use only digits, +, -, ( ) and spaces');
