const Medicine = require('../models/Medicine');
const DoseLog = require('../models/DoseLog');
const CareLink = require('../models/CareLink');
const { computeStats } = require('../utils/adherence');
const notify = require('../utils/notify');
const emails = require('../utils/emails');
const { httpError } = require('../middleware/error');
const { idEq } = require('../utils/serialize');

const owned = async (req) => {
  const med = await Medicine.findById(req.params.id);
  if (!med) throw httpError(404, 'Medicine not found');
  if (!idEq(med.user, req.user._id)) throw httpError(403, 'Not allowed');
  return med;
};

exports.list = async (req, res) => {
  res.json(await Medicine.find({ user: req.user._id }).sort({ time: 1 }));
};

exports.create = async (req, res) => {
  const { name, dosage, time, startDate, endDate, interval, stockCount, lowStockThreshold, notes } = req.body;
  if (!name || !dosage || !time || !startDate || !endDate) throw httpError(400, 'Please fill in all required fields');
  if (endDate < startDate) throw httpError(400, 'End date must be on or after the start date');

  // An offline add that was retried after a lost response must not create a second copy.
  const clientId = req.body.clientId ? String(req.body.clientId).slice(0, 60) : undefined;
  if (clientId) {
    const dup = await Medicine.findOne({ user: req.user._id, clientId });
    if (dup) return res.status(200).json(dup);
  }

  const med = await Medicine.create({
    user: req.user._id,
    clientId,
    name,
    dosage,
    time,
    startDate,
    endDate,
    notes: String(notes || '').slice(0, 200),
    interval: interval === 'Weekly' ? 'Weekly' : 'Daily',
    stockCount: stockCount !== undefined ? Math.max(0, Number(stockCount)) : 30,
    lowStockThreshold: lowStockThreshold !== undefined ? Math.max(0, Number(lowStockThreshold)) : 5,
  });
  res.status(201).json(med);
};

// Deleting a reminder keeps its dose history.
exports.remove = async (req, res) => {
  const med = await owned(req);
  await med.deleteOne();
  res.json({ message: 'Reminder removed. History kept.' });
};

exports.refill = async (req, res) => {
  const amount = Number(req.body.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw httpError(400, 'Enter a valid quantity');
  const med = await owned(req);
  med.stockCount += Math.floor(amount);
  if (med.stockCount > med.lowStockThreshold) med.lowStockMailedAt = undefined; // allow a new email next time it runs low
  await med.save();
  res.json(med);
};

exports.logDose = async (req, res) => {
  const { action, timestamp } = req.body || {};
  if (!['Taken', 'Snoozed', 'Missed'].includes(action)) throw httpError(400, 'Invalid action');
  const med = await owned(req);
  // "auto" = the alarm rang repeatedly and nobody answered. Only meaningful for Missed.
  const auto = action === 'Missed' && req.body.auto === true;

  let when = timestamp ? new Date(timestamp) : new Date();
  if (Number.isNaN(when.getTime())) when = new Date();

  // Doses saved offline are replayed with their original time. If this exact one already arrived
  // (the reply was lost and the app retried), acknowledge it without counting it twice.
  if (timestamp) {
    const dup = await DoseLog.findOne({ user: req.user._id, medicine: med._id, action, timestamp: when });
    if (dup) return res.json({ medicine: med, log: dup, duplicate: true });
  }

  if (action === 'Taken') {
    med.stockCount = Math.max(0, med.stockCount - 1);
    await med.save();
    // Took it late after an unanswered alarm: replace the automatic "missed" so it is not counted twice.
    await DoseLog.deleteMany({
      user: req.user._id,
      medicine: med._id,
      action: 'Missed',
      auto: true,
      timestamp: { $gte: new Date(Date.now() - 12 * 3600 * 1000) },
    });
  }
  const log = await DoseLog.create({
    user: req.user._id,
    medicine: med._id,
    medicineName: med.name,
    dosage: med.dosage,
    action,
    auto,
    timestamp: when,
  });

  // Alert the people in this patient's care circle who opted in (and are allowed to see it).
  const alertCircle = async (type, message, needs) => {
    const links = await CareLink.find({ patient: req.user._id, status: 'active', 'permissions.receiveAlerts': true, [`permissions.${needs}`]: true });
    await Promise.all(links.map((l) => notify({ recipient: l.member, sender: req.user._id, type, message, link: `/care/patient/${req.user._id}` })));
  };

  if (action === 'Taken' && med.stockCount <= med.lowStockThreshold) {
    await notify({
      recipient: req.user._id,
      type: 'low_stock',
      message: `${med.name} is running low - only ${med.stockCount} left. Time to refill!`,
      link: '/medicines',
    });
    await alertCircle('low_stock', `${req.user.name}'s ${med.name} is running low (${med.stockCount} left)`, 'viewMedicines');
    // One email per low-stock episode (not one per dose); reset when the medicine is refilled.
    if (!med.lowStockMailedAt) {
      med.lowStockMailedAt = new Date();
      await med.save();
      emails.sendLowStock(req.user, med);
    }
  }
  if (action === 'Missed') {
    await alertCircle(
      'missed_dose',
      auto
        ? `${req.user.name} did not respond to the ${med.name} (${med.dosage}) alarm`
        : `${req.user.name} skipped ${med.name} (${med.dosage})`,
      'viewAdherence'
    );
  }
  res.json({ medicine: med, log });
};

exports.history = async (req, res) => {
  res.json(await DoseLog.find({ user: req.user._id }).sort({ timestamp: -1 }).limit(500));
};

exports.deleteHistory = async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
  if (!ids.length) throw httpError(400, 'No records selected');
  const result = await DoseLog.deleteMany({ _id: { $in: ids }, user: req.user._id });
  res.json({ deleted: result.deletedCount });
};

exports.stats = async (req, res) => {
  res.json(await computeStats(req.user._id, Number(req.query.tz) || 0));
};

// Per-medicine adherence for a printable clinical report.
exports.report = async (req, res) => {
  const days = [30, 90, 180].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const since = new Date(Date.now() - days * 86400000);
  const logs = await DoseLog.find({ user: req.user._id, timestamp: { $gte: since } }).limit(5000);

  const rows = {};
  logs.forEach((l) => {
    const key = `${l.medicineName}|${l.dosage || ''}`;
    rows[key] = rows[key] || { medicine: l.medicineName, dosage: l.dosage || '', taken: 0, missed: 0, snoozed: 0 };
    if (l.action === 'Taken') rows[key].taken += 1;
    if (l.action === 'Missed') rows[key].missed += 1;
    if (l.action === 'Snoozed') rows[key].snoozed += 1;
  });
  const items = Object.values(rows)
    .map((r) => ({ ...r, adherence: r.taken + r.missed ? Math.round((r.taken / (r.taken + r.missed)) * 100) : null }))
    .sort((a, b) => a.medicine.localeCompare(b.medicine));

  const taken = items.reduce((n, r) => n + r.taken, 0);
  const missed = items.reduce((n, r) => n + r.missed, 0);
  const active = await Medicine.find({ user: req.user._id }).sort({ time: 1 });

  res.json({
    days,
    generatedAt: new Date(),
    overall: { taken, missed, adherence: taken + missed ? Math.round((taken / (taken + missed)) * 100) : null },
    items,
    medicines: active,
  });
};
