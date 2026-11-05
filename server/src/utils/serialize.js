const idEq = (a, b) => String(a) === String(b);

exports.idEq = idEq;

exports.userCard = (u) => ({
  _id: u._id,
  name: u.name,
  username: u.username,
  avatar: u.avatar || '',
  role: u.role || 'patient',
  organization: u.organization || '',
});

const hp = (u) => ({
  bloodGroup: u.healthProfile?.bloodGroup || '',
  allergies: u.healthProfile?.allergies || '',
  conditions: u.healthProfile?.conditions || '',
  notes: u.healthProfile?.notes || '',
  emergencyName: u.healthProfile?.emergencyName || '',
  emergencyRelation: u.healthProfile?.emergencyRelation || '',
  emergencyPhone: u.healthProfile?.emergencyPhone || '',
  updatedAt: u.healthProfile?.updatedAt || null,
});

exports.healthProfile = hp;

exports.authUser = (u) => ({
  ...exports.userCard(u),
  email: u.email,
  phone: u.phone || '',
  isAdmin: !!u.isAdmin,
  healthProfile: hp(u),
});
