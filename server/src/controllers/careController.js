const CareLink = require('../models/CareLink');
const User = require('../models/User');
const Medicine = require('../models/Medicine');
const DoseLog = require('../models/DoseLog');
const Notification = require('../models/Notification');
const notify = require('../utils/notify');
const { emitToUser } = require('../utils/socket');
const { httpError } = require('../middleware/error');
const { userCard, healthProfile, idEq } = require('../utils/serialize');
const { computeStats } = require('../utils/adherence');

const RELATIONS = ['family', 'caregiver', 'clinician'];
const PERM_KEYS = ['viewAdherence', 'viewMedicines', 'viewProfile', 'receiveAlerts'];
const DEFAULT_PERMS = { viewAdherence: true, viewMedicines: false, viewProfile: false, receiveAlerts: true };

const cleanPerms = (input = {}, base = DEFAULT_PERMS) =>
  PERM_KEYS.reduce((o, k) => ({ ...o, [k]: input[k] !== undefined ? Boolean(input[k]) : Boolean(base[k]) }), {});

// Accounts created by older versions may not have an isActive / suspended field at all,
// so "available" means "not explicitly switched off" (never `isActive: true`).
const AVAILABLE = { isActive: { $ne: false }, suspended: { $ne: true } };
const escapeRe = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findExact = async (identifier, selfId) => {
  // Forgive the things people naturally type: "@priya", " Priya ", "PRIYA@Example.com".
  const id = String(identifier || '').normalize('NFKC').trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
  if (id.length < 3) throw httpError(400, 'Enter a full username or email address');
  // Exact (whole-value) match, case-insensitive so older accounts stored with capitals are still found.
  const exact = new RegExp(`^${escapeRe(id)}$`, 'i');
  const u = await User.findOne({ ...AVAILABLE, $or: [{ email: id }, { username: id }, { email: exact }, { username: exact }] });
  if (u && idEq(u._id, selfId)) throw httpError(400, 'That is your own account - enter the username or email of the other person');
  if (!u) throw httpError(404, 'No account found with that exact username or email');
  return u;
};

// A failed notification must never make the real action (invite, accept...) look like it failed.
const safeNotify = async (payload) => {
  try {
    return await notify(payload);
  } catch (err) {
    console.error('notify failed:', err.message);
    return null;
  }
};

// Tell both people's open screens to refresh the Care Circle right now.
const pingCare = (...ids) => ids.filter(Boolean).forEach((id) => emitToUser(id, 'care:update', { at: Date.now() }));

const shape = (l, me) => ({
  _id: l._id,
  relation: l.relation,
  status: l.status,
  permissions: cleanPerms(l.permissions),
  patient: userCard(l.patient),
  member: userCard(l.member),
  iAmPatient: idEq(l.patient._id, me),
  createdAt: l.createdAt,
});

const POP = 'name username avatar role organization isActive suspended';
const unavailable = (u) => !u || u.isActive === false || u.suspended;

/* Exact-match lookup: you must already know the username or email. No browsing, no suggestions. */
exports.lookup = async (req, res) => {
  res.json(userCard(await findExact(req.query.identifier, req.user._id)));
};

exports.overview = async (req, res) => {
  const me = req.user._id;
  const links = await CareLink.find({ $or: [{ patient: me }, { member: me }] })
    .populate('patient', POP)
    .populate('member', POP)
    .sort({ updatedAt: -1 });

  const out = { circle: [], caring: [], incoming: [], sent: [] };
  links.filter((l) => !unavailable(l.patient) && !unavailable(l.member)).forEach((l) => {
    const item = shape(l, me);
    if (l.status === 'pending') (idEq(l.invitedBy, me) ? out.sent : out.incoming).push(item);
    else if (item.iAmPatient) out.circle.push(item);
    else out.caring.push(item);
  });

  // 30-day adherence for people I care for (only where they allowed it).
  const visible = out.caring.filter((c) => c.permissions.viewAdherence).map((c) => c.patient._id);
  if (visible.length) {
    const rows = await DoseLog.aggregate([
      { $match: { user: { $in: visible }, timestamp: { $gte: new Date(Date.now() - 30 * 86400000) }, action: { $in: ['Taken', 'Missed'] } } },
      { $group: { _id: { user: '$user', action: '$action' }, n: { $sum: 1 } } },
    ]);
    out.caring.forEach((c) => {
      if (!c.permissions.viewAdherence) return;
      const get = (a) => rows.find((r) => idEq(r._id.user, c.patient._id) && r._id.action === a)?.n || 0;
      const t = get('Taken');
      const m = get('Missed');
      c.adherence = t + m ? Math.round((t / (t + m)) * 100) : null;
    });
  }
  res.json(out);
};

exports.invite = async (req, res) => {
  const { identifier, relation, mode, permissions } = req.body;
  if (!RELATIONS.includes(relation)) throw httpError(400, 'Choose how this person is related to the patient');
  if (!['share', 'request'].includes(mode)) throw httpError(400, 'Invalid request');

  const target = await findExact(identifier, req.user._id);
  const share = mode === 'share'; // true: I am the patient and invite someone to see my data
  const patient = share ? req.user._id : target._id;
  const member = share ? target._id : req.user._id;

  const existing = await CareLink.findOne({ patient, member });
  if (existing) {
    if (existing.status === 'active') throw httpError(409, 'You are already connected');
    throw httpError(
      409,
      idEq(existing.invitedBy, req.user._id)
        ? 'You already sent an invitation - waiting for their reply'
        : 'They already invited you - find it under "Requests for you" and accept it'
    );
  }

  const link = await CareLink.create({
    patient,
    member,
    relation,
    invitedBy: req.user._id,
    permissions: share ? cleanPerms(permissions) : DEFAULT_PERMS,
  });
  await safeNotify({
    recipient: target._id,
    sender: req.user._id,
    type: 'invite',
    message: share
      ? `${req.user.name} invited you to their care circle as ${relation}`
      : `${req.user.name} asked to be added as a ${relation} for your care`,
    link: '/care',
  });
  pingCare(patient, member);
  await link.populate([{ path: 'patient', select: POP }, { path: 'member', select: POP }]);
  res.status(201).json(shape(link, req.user._id));
};

exports.respond = async (req, res) => {
  const me = req.user._id;
  const link = await CareLink.findById(req.params.id);
  if (!link || link.status !== 'pending') throw httpError(404, 'Invitation not found');
  const isPatient = idEq(link.patient, me);
  if (!isPatient && !idEq(link.member, me)) throw httpError(403, 'Not allowed');
  if (idEq(link.invitedBy, me)) throw httpError(403, 'Waiting for the other person to respond');

  const other = isPatient ? link.member : link.patient;
  if (!req.body.accept) {
    await link.deleteOne();
    await safeNotify({
      recipient: other,
      sender: me,
      type: 'invite_declined',
      message: `${req.user.name} declined your care circle request`,
      link: '/care',
    });
    pingCare(me, other);
    return res.json({ ok: true });
  }
  // Only the patient decides what is shared - they may adjust permissions while accepting.
  if (isPatient && req.body.permissions) link.permissions = cleanPerms(req.body.permissions, link.permissions);
  link.status = 'active';
  await link.save();
  await safeNotify({
    recipient: isPatient ? link.member : link.patient,
    sender: me,
    type: 'invite_accepted',
    message: `${req.user.name} accepted your care circle request`,
    link: '/care',
  });
  pingCare(me, other);
  res.json({ ok: true });
};

exports.updatePermissions = async (req, res) => {
  const link = await CareLink.findById(req.params.id);
  if (!link) throw httpError(404, 'Connection not found');
  if (!idEq(link.patient, req.user._id)) throw httpError(403, 'Only the patient can change what is shared');
  link.permissions = cleanPerms(req.body.permissions, link.permissions);
  await link.save();
  pingCare(link.patient, link.member);
  res.json({ permissions: cleanPerms(link.permissions) });
};

// Either side can end a connection (or cancel a pending invitation) at any time.
exports.remove = async (req, res) => {
  const link = await CareLink.findById(req.params.id);
  if (!link) throw httpError(404, 'Connection not found');
  const isPatient = idEq(link.patient, req.user._id);
  if (!isPatient && !idEq(link.member, req.user._id)) throw httpError(403, 'Not allowed');
  const wasActive = link.status === 'active';
  await link.deleteOne();
  pingCare(link.patient, link.member);
  if (wasActive) {
    await safeNotify({
      recipient: isPatient ? link.member : link.patient,
      sender: req.user._id,
      type: 'access_removed',
      message: isPatient ? `${req.user.name} stopped sharing their health data with you` : `${req.user.name} left your care circle`,
      link: '/care',
    });
  }
  res.json({ ok: true });
};

/* What a caregiver / clinician sees about one patient - strictly limited to granted permissions. */
exports.patientSummary = async (req, res) => {
  const link = await CareLink.findOne({ patient: req.params.patientId, member: req.user._id, status: 'active' });
  if (!link) throw httpError(404, 'You do not have access to this person');
  const patient = await User.findOne({ _id: link.patient, ...AVAILABLE });
  if (!patient) throw httpError(404, 'This account is no longer available');

  const p = cleanPerms(link.permissions);
  const out = { patient: userCard(patient), relation: link.relation, permissions: p, since: link.updatedAt };
  const tz = Number(req.query.tz) || 0;

  if (p.viewAdherence || p.viewMedicines) {
    const s = await computeStats(patient._id, tz);
    if (p.viewAdherence) {
      out.stats = { adherence: s.adherence, streak: s.streak, taken30: s.taken30, missed30: s.missed30, week: s.week };
      out.recent = await DoseLog.find({ user: patient._id }).sort({ timestamp: -1 }).limit(12).select('medicineName dosage action auto timestamp');
    }
    if (p.viewMedicines) {
      out.medicines = await Medicine.find({ user: patient._id }).sort({ time: 1 });
      out.today = s.today;
      out.todayAuto = s.todayAuto;
    }
  }
  if (p.viewProfile) out.healthProfile = { ...healthProfile(patient), phone: patient.phone || '' };
  res.json(out);
};

/* A caregiver / family member / clinician sends a gentle "please take your medicine" reminder.
 * Needs an active connection; limited to one every 15 minutes per person so it cannot be used to spam. */
exports.nudge = async (req, res) => {
  const link = await CareLink.findOne({ patient: req.params.patientId, member: req.user._id, status: 'active' });
  if (!link) throw httpError(404, 'You do not have access to this person');
  const patient = await User.findOne({ _id: link.patient, ...AVAILABLE });
  if (!patient) throw httpError(404, 'This account is no longer available');

  const recent = await Notification.findOne({
    recipient: patient._id,
    sender: req.user._id,
    type: 'nudge',
    createdAt: { $gt: new Date(Date.now() - 15 * 60 * 1000) },
  });
  if (recent) throw httpError(429, 'You already sent a reminder a moment ago. Please wait a few minutes before sending another.');

  let medName = '';
  const medicineId = req.body && req.body.medicineId;
  if (medicineId && link.permissions.viewMedicines) {
    const med = await Medicine.findOne({ _id: medicineId, user: patient._id });
    medName = med ? med.name : '';
  }
  await safeNotify({
    recipient: patient._id,
    sender: req.user._id,
    type: 'nudge',
    message: medName
      ? `${req.user.name} is reminding you to take ${medName}`
      : `${req.user.name} is checking in - please remember to take your medicines`,
    link: '/medicines',
  });
  res.json({ ok: true });
};
