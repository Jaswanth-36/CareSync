const User = require('../models/User');
const { httpError } = require('../middleware/error');
const { authUser } = require('../utils/serialize');
const { removeAvatarFile } = require('../utils/avatarFiles');
const { NAME_MSG, isNameValid, USERNAME_MSG, PHONE_RE, BLOOD_GROUPS, normalizeUsername, isUsernameValid } = require('../utils/validators');

const ROLES = ['patient', 'caregiver', 'clinician'];

// Profile: name, username, role, phone, organisation, photo. (multipart because of the photo)
exports.updateMe = async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const { name, username, role, phone, organization } = body;

  if (name !== undefined) {
    // Only checked when it changes, so older accounts with a shorter name can still save other edits.
    if (String(name).trim() !== user.name) {
      if (!isNameValid(name)) throw httpError(400, NAME_MSG);
      user.name = String(name).trim();
    }
  }
  if (username !== undefined) {
    const uname = normalizeUsername(username);
    // Only checked when it changes, so people who registered with an older, shorter username can still save other edits.
    if (uname !== user.username) {
      if (!isUsernameValid(uname)) throw httpError(400, USERNAME_MSG);
      if (await User.exists({ username: uname })) throw httpError(409, 'Username is already taken');
      user.username = uname;
    }
  }
  if (role !== undefined) {
    if (!ROLES.includes(role)) throw httpError(400, 'Invalid role');
    user.role = role;
  }
  if (phone !== undefined) {
    if (!PHONE_RE.test(phone)) throw httpError(400, 'Phone number can only contain digits, +, -, ( ) and spaces');
    user.phone = phone;
  }
  if (organization !== undefined) user.organization = organization;

  if (req.file) {
    removeAvatarFile(user.avatar);
    user.avatar = `/uploads/${req.file.filename}`;
  } else if (body.removeAvatar === 'true' || body.removeAvatar === true) {
    removeAvatarFile(user.avatar);
    user.avatar = '';
  }
  await user.save();
  res.json({ user: authUser(user) });
};

// Health profile: saved on its own so it is obvious what "Save" does.
exports.updateHealth = async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const text = ['allergies', 'conditions', 'notes', 'emergencyName', 'emergencyRelation'];

  if (body.bloodGroup !== undefined) {
    if (!BLOOD_GROUPS.includes(body.bloodGroup)) throw httpError(400, 'Choose a valid blood group');
    user.healthProfile.bloodGroup = body.bloodGroup;
  }
  text.forEach((k) => {
    if (body[k] !== undefined) user.healthProfile[k] = String(body[k]);
  });
  if (body.emergencyPhone !== undefined) {
    if (!PHONE_RE.test(body.emergencyPhone)) throw httpError(400, 'Emergency phone can only contain digits, +, -, ( ) and spaces');
    user.healthProfile.emergencyPhone = body.emergencyPhone;
  }
  if (user.healthProfile.emergencyPhone && !user.healthProfile.emergencyName) {
    throw httpError(400, 'Add the name of your emergency contact too');
  }
  user.healthProfile.updatedAt = new Date();
  await user.save();
  res.json({ user: authUser(user) });
};
