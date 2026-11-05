const Medicine = require('../models/Medicine');
const DoseLog = require('../models/DoseLog');
const CareLink = require('../models/CareLink');
const Notification = require('../models/Notification');
const User = require('../models/User');

// Permanently removes a person and everything attached to them (used by self-delete and by admins).
exports.deleteUserAndData = async (id) => {
  await Promise.all([
    Medicine.deleteMany({ user: id }),
    DoseLog.deleteMany({ user: id }),
    CareLink.deleteMany({ $or: [{ patient: id }, { member: id }] }),
    Notification.deleteMany({ $or: [{ recipient: id }, { sender: id }] }),
  ]);
  await User.findByIdAndDelete(id);
};
