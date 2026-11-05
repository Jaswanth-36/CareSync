const User = require('../models/User');
const Medicine = require('../models/Medicine');
const DoseLog = require('../models/DoseLog');
const CareLink = require('../models/CareLink');
const AdminLog = require('../models/AdminLog');
const { issueResetLink, devLinksAllowed } = require('../utils/passwordReset');
const emails = require('../utils/emails');
const { deleteUserAndData } = require('../utils/accountData');
const { httpError } = require('../middleware/error');
const { idEq } = require('../utils/serialize');

/* Privacy rule for this portal: administrators manage ACCOUNTS. They see who has an account, when it was made,
 * how much it is used (counts) and can suspend, promote, send a reset link or delete it.
 * They never see medicines, dose history, allergies, conditions or any other health data. */

const DAY = 86400000;
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const accountView = (u, extra = {}) => ({
  _id: u._id,
  name: u.name,
  username: u.username,
  email: u.email,
  role: u.role,
  isAdmin: !!u.isAdmin,
  isActive: u.isActive !== false,
  suspended: !!u.suspended,
  createdAt: u.createdAt,
  lastLoginAt: u.lastLoginAt || null,
  ...extra,
});

const record = (req, action, target) =>
  AdminLog.create({ admin: req.user._id, adminUsername: req.user.username, action, targetId: target._id, targetUsername: target.username });

const findTarget = async (req) => {
  const u = await User.findById(req.params.id);
  if (!u) throw httpError(404, 'Account not found');
  return u;
};

// Is there at least one OTHER administrator who can still sign in?
const otherAdminExists = (excludeId) =>
  User.exists({ _id: { $ne: excludeId }, isAdmin: true, suspended: { $ne: true }, isActive: { $ne: false } });

const lastNDays = (n) => {
  const days = [];
  for (let i = n - 1; i >= 0; i -= 1) days.push(new Date(Date.now() - i * DAY).toISOString().slice(0, 10));
  return days;
};

exports.stats = async (req, res) => {
  const now = Date.now();
  const since14 = new Date(now - 14 * DAY);
  const day = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field } });

  const [total, suspended, deactivated, admins, byRole, newWeek, medicines, doses24h, doses7d, activeLinks, pendingLinks, signups, doseDaily, adh] =
    await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ suspended: true }),
      User.countDocuments({ isActive: false, suspended: { $ne: true } }),
      User.countDocuments({ isAdmin: true }),
      User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
      User.countDocuments({ createdAt: { $gte: new Date(now - 7 * DAY) } }),
      Medicine.countDocuments({}),
      DoseLog.countDocuments({ timestamp: { $gte: new Date(now - DAY) }, action: { $ne: 'Snoozed' } }),
      DoseLog.countDocuments({ timestamp: { $gte: new Date(now - 7 * DAY) }, action: { $ne: 'Snoozed' } }),
      CareLink.countDocuments({ status: 'active' }),
      CareLink.countDocuments({ status: 'pending' }),
      User.aggregate([{ $match: { createdAt: { $gte: since14 } } }, { $group: { _id: day('$createdAt'), n: { $sum: 1 } } }]),
      DoseLog.aggregate([
        { $match: { timestamp: { $gte: since14 }, action: { $in: ['Taken', 'Missed'] } } },
        { $group: { _id: { d: day('$timestamp'), a: '$action' }, n: { $sum: 1 } } },
      ]),
      DoseLog.aggregate([
        { $match: { timestamp: { $gte: new Date(now - 30 * DAY) }, action: { $in: ['Taken', 'Missed'] } } },
        { $group: { _id: '$action', n: { $sum: 1 } } },
      ]),
    ]);

  const roles = { patient: 0, caregiver: 0, clinician: 0 };
  byRole.forEach((r) => { if (r._id in roles) roles[r._id] = r.n; });
  const taken = adh.find((x) => x._id === 'Taken')?.n || 0;
  const missed = adh.find((x) => x._id === 'Missed')?.n || 0;

  res.json({
    users: { total, active: total - suspended - deactivated, suspended, deactivated, admins, newThisWeek: newWeek, roles },
    medicines,
    doses: { last24h: doses24h, last7d: doses7d, adherence30d: taken + missed ? Math.round((taken / (taken + missed)) * 100) : null },
    care: { active: activeLinks, pending: pendingLinks },
    signupsByDay: lastNDays(14).map((d) => ({ date: d, count: signups.find((s) => s._id === d)?.n || 0 })),
    dosesByDay: lastNDays(14).map((d) => ({
      date: d,
      taken: doseDaily.find((x) => x._id.d === d && x._id.a === 'Taken')?.n || 0,
      missed: doseDaily.find((x) => x._id.d === d && x._id.a === 'Missed')?.n || 0,
    })),
  });
};

exports.listUsers = async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15));
  const q = String(req.query.q || '').trim().slice(0, 60);
  const status = String(req.query.status || 'all');
  const role = String(req.query.role || 'all');

  const filter = {};
  if (q) {
    const re = new RegExp(escapeRe(q), 'i');
    filter.$or = [{ name: re }, { username: re }, { email: re }];
  }
  if (status === 'suspended') filter.suspended = true;
  else if (status === 'deactivated') Object.assign(filter, { isActive: false, suspended: { $ne: true } });
  else if (status === 'active') Object.assign(filter, { isActive: { $ne: false }, suspended: { $ne: true } });
  if (role === 'admin') filter.isAdmin = true;
  else if (['patient', 'caregiver', 'clinician'].includes(role)) filter.role = role;

  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
  ]);

  const ids = users.map((u) => u._id);
  const meds = ids.length ? await Medicine.aggregate([{ $match: { user: { $in: ids } } }, { $group: { _id: '$user', n: { $sum: 1 } } }]) : [];
  res.json({
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    total,
    users: users.map((u) => accountView(u, { medicines: meds.find((m) => idEq(m._id, u._id))?.n || 0 })),
  });
};

exports.getUser = async (req, res) => {
  const u = await findTarget(req);
  const [medicines, doses, asPatient, asMember, lastDose] = await Promise.all([
    Medicine.countDocuments({ user: u._id }),
    DoseLog.countDocuments({ user: u._id }),
    CareLink.countDocuments({ patient: u._id, status: 'active' }),
    CareLink.countDocuments({ member: u._id, status: 'active' }),
    DoseLog.findOne({ user: u._id }).sort({ timestamp: -1 }).select('timestamp'),
  ]);
  res.json(accountView(u, { phone: u.phone || '', organization: u.organization || '', counts: { medicines, doses, peopleWhoSeeTheirData: asPatient, peopleTheyCareFor: asMember }, lastDoseAt: lastDose?.timestamp || null }));
};

// Body may contain: suspended (bool), isAdmin (bool). Anything else is ignored.
exports.updateUser = async (req, res) => {
  const u = await findTarget(req);
  const { suspended, isAdmin } = req.body || {};
  const self = idEq(u._id, req.user._id);

  if (suspended !== undefined) {
    const want = Boolean(suspended);
    if (want && self) throw httpError(400, 'You cannot suspend your own account');
    if (want && u.isAdmin) throw httpError(400, 'Remove administrator rights first, then suspend this account');
    if (want !== !!u.suspended) {
      u.suspended = want;
      await u.save();
      await record(req, want ? 'suspend' : 'restore', u);
    }
  }
  if (isAdmin !== undefined) {
    const want = Boolean(isAdmin);
    if (!want && self && !(await otherAdminExists(u._id))) throw httpError(400, 'You are the only administrator. Promote someone else first.');
    if (want && u.suspended) throw httpError(400, 'Restore this account before making it an administrator');
    if (want !== !!u.isAdmin) {
      u.isAdmin = want;
      await u.save();
      await record(req, want ? 'make_admin' : 'remove_admin', u);
    }
  }
  res.json(accountView(u));
};

// Emails the person a password-reset link. Admins never see or set anyone's password.
exports.sendResetLink = async (req, res) => {
  const u = await findTarget(req);
  if (u.suspended) throw httpError(400, 'Restore this account before sending a reset link');
  let link;
  try {
    link = await issueResetLink(u);
  } catch {
    throw httpError(502, 'The email could not be sent. Check the SMTP settings in server/.env');
  }
  await record(req, 'reset_link', u);
  const out = { message: `Reset link sent to ${u.email}` };
  if (devLinksAllowed()) out.devResetLink = link;
  res.json(out);
};

exports.deleteUser = async (req, res) => {
  const u = await findTarget(req);
  if (idEq(u._id, req.user._id)) throw httpError(400, 'Delete your own account from Settings instead');
  if (u.isAdmin) throw httpError(400, 'Remove administrator rights first, then delete this account');
  if (!req.body || String(req.body.confirm || '').toLowerCase() !== u.username) {
    throw httpError(400, 'Type the username to confirm deletion');
  }
  await record(req, 'delete_user', u);
  const copy = { name: u.name, email: u.email };
  await deleteUserAndData(u._id);
  emails.sendDeleted(copy, true);
  res.json({ message: 'Account and all of its data were permanently deleted' });
};

exports.logs = async (req, res) => {
  res.json(await AdminLog.find({}).sort({ createdAt: -1 }).limit(40).lean());
};
