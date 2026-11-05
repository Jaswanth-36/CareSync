/* Demo data: a patient, a caregiver, a clinician, a person you care for, pending requests, history and alerts.
 * Run: npm run seed   (only touches accounts ending in @demo.caresync.app)
 * Login: demo@demo.caresync.app / caresync123
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const User = require('./src/models/User');
const Medicine = require('./src/models/Medicine');
const DoseLog = require('./src/models/DoseLog');
const CareLink = require('./src/models/CareLink');
const Notification = require('./src/models/Notification');

const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000);

(async () => {
  await connectDB();

  const old = (await User.find({ email: /@demo\.caresync\.app$/ }).select('_id')).map((u) => u._id);
  await Promise.all([
    Medicine.deleteMany({ user: { $in: old } }),
    DoseLog.deleteMany({ user: { $in: old } }),
    CareLink.deleteMany({ $or: [{ patient: { $in: old } }, { member: { $in: old } }] }),
    Notification.deleteMany({ recipient: { $in: old } }),
    User.deleteMany({ _id: { $in: old } }),
  ]);

  const password = await bcrypt.hash('caresync123', 10);
  const make = (name, username, extra = {}) =>
    User.create({ name, username, email: `${username.replace(/\./g, '')}@demo.caresync.app`, password, ...extra });

  const demo = await make('Demo User', 'demo', {
    role: 'patient',
    phone: '+91 98765 43210',
    healthProfile: { bloodGroup: 'B+', allergies: 'Penicillin', conditions: 'Type 2 diabetes, high cholesterol', notes: 'Carries glucose tablets. Takes Metformin with breakfast.', emergencyName: 'Priya Nair', emergencyRelation: 'Sister', emergencyPhone: '+91 98200 11122', updatedAt: new Date() },
  });
  const priya = await make('Priya Nair', 'priya', { role: 'caregiver' });
  const meera = await make('Dr. Meera Iyer', 'dr.meera', { role: 'clinician', organization: 'Sunrise Family Clinic' });
  const aarav = await make('Aarav Sharma', 'aarav', { role: 'patient', healthProfile: { bloodGroup: 'O+', allergies: 'None known', conditions: 'Hypertension', emergencyName: 'Neha Sharma', emergencyRelation: 'Wife', emergencyPhone: '+91 98111 22233', updatedAt: new Date() } });
  const sneha = await make('Sneha Patil', 'sneha', { role: 'caregiver' });
  // Demo administrator for the Admin portal (/admin). Demo only - never run this seed against a real deployment.
  await User.create({ name: 'Demo Admin', username: 'admin', email: 'admin@demo.caresync.app', password: await bcrypt.hash('admin12345', 10), isAdmin: true });

  const link = (patient, member, relation, permissions, status = 'active', invitedBy = patient) =>
    CareLink.create({ patient: patient._id, member: member._id, relation, status, invitedBy: invitedBy._id, permissions });

  const all = { viewAdherence: true, viewMedicines: true, viewProfile: true, receiveAlerts: true };
  await link(demo, priya, 'family', all); // Priya looks after demo
  await link(demo, meera, 'clinician', { viewAdherence: true, viewMedicines: true, viewProfile: true, receiveAlerts: false }); // doctor sees everything, no alerts
  await link(aarav, demo, 'family', { viewAdherence: true, viewMedicines: true, viewProfile: false, receiveAlerts: true }); // demo cares for Aarav
  await link(demo, sneha, 'caregiver', { viewAdherence: true, viewMedicines: false, viewProfile: false, receiveAlerts: true }, 'pending', sneha); // incoming request to demo

  const start = iso(daysAgo(14));
  const end = iso(daysAgo(-30));
  const medsFor = (user, defs) => Medicine.insertMany(defs.map((d) => ({ user: user._id, startDate: start, endDate: end, ...d })));

  const demoMeds = await medsFor(demo, [
    { name: 'Metformin', dosage: '500 mg', time: '08:00', stockCount: 18, notes: 'With breakfast' },
    { name: 'Vitamin D3', dosage: '1 capsule', time: '13:00', stockCount: 4, notes: 'After lunch' },
    { name: 'Atorvastatin', dosage: '10 mg', time: '21:30', stockCount: 25, notes: 'At night' },
  ]);
  const aaravMeds = await medsFor(aarav, [
    { name: 'Amlodipine', dosage: '5 mg', time: '07:30', stockCount: 9 },
    { name: 'Telmisartan', dosage: '40 mg', time: '20:00', stockCount: 22 },
  ]);

  const logs = [];
  const addLogs = (user, meds, days, missedIf) => {
    for (let d = days; d >= 1; d -= 1) {
      meds.forEach((m, i) => {
        const [h, min] = m.time.split(':').map(Number);
        const when = new Date(Date.now() - d * 86400000);
        when.setHours(h, min + 2, 0, 0);
        logs.push({ user: user._id, medicine: m._id, medicineName: m.name, dosage: m.dosage, action: missedIf(d, i) ? 'Missed' : 'Taken', timestamp: when });
      });
    }
  };
  addLogs(demo, demoMeds, 14, (d, i) => (d === 6 && i === 1) || (d === 11 && i === 2));
  addLogs(aarav, aaravMeds, 14, (d, i) => (i === 1 && [2, 3, 5, 9].includes(d)) || d === 4); // a few misses so alerts matter

  // Make one of Aarav's misses an alarm nobody answered (shows as "No response" to people who look after him).
  const unanswered = logs.find((l) => String(l.user) === String(aarav._id) && l.medicineName === 'Amlodipine' && l.action === 'Missed');
  if (unanswered) unanswered.auto = true;

  await DoseLog.insertMany(logs);

  await Notification.insertMany([
    { recipient: demo._id, sender: aarav._id, type: 'missed_dose', message: 'Aarav Sharma skipped Telmisartan (40 mg)', link: `/care/patient/${aarav._id}` },
    { recipient: demo._id, sender: sneha._id, type: 'invite', message: 'Sneha Patil asked to be added as a caregiver for your care', link: '/care' },
    { recipient: demo._id, type: 'low_stock', message: 'Vitamin D3 is running low - only 4 left. Time to refill!', link: '/medicines' },
  ]);

  console.log('\nDemo data ready.\n  Login:    demo@demo.caresync.app  (or username: demo)\n  Password: caresync123\n  Also try: priya (caregiver), dr.meera (clinician), aarav, sneha - same password\n  Admin portal (/admin): admin@demo.caresync.app (or username: admin)  password: admin12345\n');
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
