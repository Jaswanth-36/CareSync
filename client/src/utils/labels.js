export const ROLE_LABEL = { patient: 'Patient', caregiver: 'Caregiver', clinician: 'Clinician' };
export const RELATION_LABEL = { family: 'Family member', caregiver: 'Caregiver', clinician: 'Doctor / clinician' };

export const PERMISSIONS = [
  ['viewAdherence', 'Adherence & streaks', 'Adherence %, weekly chart and recent doses (taken / skipped)'],
  ['viewMedicines', 'Medicine list & stock', 'Medicine names, doses, schedule, notes and remaining stock'],
  ['viewProfile', 'Health profile', 'Allergies, conditions and emergency contact'],
  ['receiveAlerts', 'Alerts', 'Notify them when you skip a dose or stock runs low'],
];
