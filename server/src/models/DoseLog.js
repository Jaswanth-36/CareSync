const mongoose = require('mongoose');

// Stored independently so history survives when a reminder is deleted.
const doseLogSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  medicine: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine' },
  medicineName: { type: String, required: true },
  dosage: { type: String },
  action: { type: String, enum: ['Taken', 'Snoozed', 'Missed'], required: true },
  // true when the alarm rang several times and nobody answered (as opposed to the person pressing "Skip").
  auto: { type: Boolean, default: false },
  timestamp: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('DoseLog', doseLogSchema);
