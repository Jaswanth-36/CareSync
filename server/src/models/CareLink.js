const mongoose = require('mongoose');

/* A consent-based connection between a patient and someone who helps look after them.
 *   patient = the person whose data is shared
 *   member  = the caregiver / family member / clinician who can see it
 * Either side can start it (invitedBy); the OTHER side must accept. The patient controls permissions.
 */
const careLinkSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    relation: { type: String, enum: ['family', 'caregiver', 'clinician'], required: true }, // the member's role for this patient
    status: { type: String, enum: ['pending', 'active'], default: 'pending' },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    permissions: {
      viewAdherence: { type: Boolean, default: true }, // adherence %, streak, history chart, recent doses
      viewMedicines: { type: Boolean, default: false }, // medicine list, schedule, stock
      viewProfile: { type: Boolean, default: false }, // allergies, conditions, emergency contact
      receiveAlerts: { type: Boolean, default: true }, // missed-dose and low-stock notifications
    },
  },
  { timestamps: true }
);

careLinkSchema.index({ patient: 1, member: 1 }, { unique: true });

module.exports = mongoose.model('CareLink', careLinkSchema);
