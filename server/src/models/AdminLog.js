const mongoose = require('mongoose');

// Small audit trail of what administrators did to accounts.
const adminLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    adminUsername: { type: String, required: true },
    action: { type: String, required: true }, // suspend | restore | make_admin | remove_admin | reset_link | delete_user
    targetId: { type: mongoose.Schema.Types.ObjectId },
    targetUsername: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model('AdminLog', adminLogSchema);
