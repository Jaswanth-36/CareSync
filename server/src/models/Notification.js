const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    type: {
      type: String,
      enum: ['invite', 'invite_accepted', 'invite_declined', 'access_removed', 'missed_dose', 'low_stock', 'nudge'],
      required: true,
    },
    message: { type: String, default: '' },
    link: { type: String, default: '' }, // in-app path to open
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
