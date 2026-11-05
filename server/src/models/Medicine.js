const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    dosage: { type: String, required: true, trim: true, maxlength: 40 },
    time: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ }, // HH:MM (24h)
    startDate: { type: String, required: true }, // YYYY-MM-DD
    endDate: { type: String, required: true },
    notes: { type: String, default: '', trim: true, maxlength: 200 }, // e.g. "after food"
    interval: { type: String, enum: ['Daily', 'Weekly'], default: 'Daily' },
    stockCount: { type: Number, default: 30, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    lowStockMailedAt: { type: Date }, // low-stock email already sent; cleared when the stock is refilled
    clientId: { type: String, default: undefined, index: true }, // set by the app when a medicine was added offline (prevents duplicates on retry)
  },
  { timestamps: true }
);

module.exports = mongoose.model('Medicine', medicineSchema);
