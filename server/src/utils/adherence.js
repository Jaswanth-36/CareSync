const DoseLog = require('../models/DoseLog');

// Adherence, streak, last-7-days chart data and today's status per medicine.
// tz = minutes, from the browser's Date.getTimezoneOffset().
exports.computeStats = async (userId, tz = 0) => {
  const dayKey = (d) => new Date(new Date(d).getTime() - tz * 60000).toISOString().slice(0, 10);
  const since = new Date(Date.now() - 60 * 86400000);
  const logs = await DoseLog.find({ user: userId, timestamp: { $gte: since } }).sort({ timestamp: 1 });

  const todayKey = dayKey(Date.now());
  const days = {};
  const today = {};
  const todayAuto = {}; // medicine id -> true when today's skipped dose was an alarm nobody answered
  let taken30 = 0;
  let missed30 = 0;
  const cutoff30 = Date.now() - 30 * 86400000;

  logs.forEach((l) => {
    const k = dayKey(l.timestamp);
    days[k] = days[k] || { taken: 0, missed: 0 };
    if (l.action === 'Taken') days[k].taken += 1;
    if (l.action === 'Missed') days[k].missed += 1;
    if (l.timestamp.getTime() >= cutoff30) {
      if (l.action === 'Taken') taken30 += 1;
      if (l.action === 'Missed') missed30 += 1;
    }
    if (k === todayKey && l.medicine && l.action !== 'Snoozed') {
      today[String(l.medicine)] = l.action;
      todayAuto[String(l.medicine)] = l.action === 'Missed' && !!l.auto;
    }
  });

  let streak = 0;
  const cursor = new Date(Date.now() - tz * 60000);
  if (!days[todayKey]?.taken) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (days[cursor.toISOString().slice(0, 10)]?.taken) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  const week = [];
  for (let i = 6; i >= 0; i -= 1) {
    const k = new Date(Date.now() - tz * 60000 - i * 86400000).toISOString().slice(0, 10);
    week.push({ date: k, taken: days[k]?.taken || 0, missed: days[k]?.missed || 0 });
  }

  const total = taken30 + missed30;
  return { adherence: total ? Math.round((taken30 / total) * 100) : 100, streak, taken30, missed30, week, today, todayAuto };
};
