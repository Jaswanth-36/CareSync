const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    // How this person uses CareSync. Only a label - access is always controlled by Care Circle permissions.
    role: { type: String, enum: ['patient', 'caregiver', 'clinician'], default: 'patient' },
    // Administrator of the CareSync deployment. Never settable through the public API (only via ADMIN_* env or another admin).
    isAdmin: { type: Boolean, default: false },
    phone: { type: String, default: '', trim: true, maxlength: 20 },
    organization: { type: String, default: '', trim: true, maxlength: 80 }, // clinic / hospital / pharmacy
    avatar: { type: String, default: '' },
    healthProfile: {
      bloodGroup: { type: String, enum: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], default: '' },
      allergies: { type: String, default: '', trim: true, maxlength: 300 },
      conditions: { type: String, default: '', trim: true, maxlength: 300 },
      notes: { type: String, default: '', trim: true, maxlength: 400 }, // anything else a responder or doctor should know
      emergencyName: { type: String, default: '', trim: true, maxlength: 60 },
      emergencyRelation: { type: String, default: '', trim: true, maxlength: 40 },
      emergencyPhone: { type: String, default: '', trim: true, maxlength: 20 },
      updatedAt: { type: Date },
    },
    isActive: { type: Boolean, default: true }, // the person can switch this themselves (deactivate / reactivate)
    suspended: { type: Boolean, default: false }, // only an administrator can switch this
    lastLoginAt: { type: Date },
    // Email verification. Defaults to true so accounts created before v5 keep working;
    // the register endpoint explicitly sets it to false for every new sign-up.
    emailVerified: { type: Boolean, default: true },
    emailOtpHash: { type: String, select: false },
    emailOtpExpires: { type: Date, select: false },
    emailOtpAttempts: { type: Number, select: false },
    emailOtpSentAt: { type: Date, select: false },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
