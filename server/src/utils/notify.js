const Notification = require('../models/Notification');
const { emitToUser } = require('./socket');

// Saves a notification and pushes it to the recipient in real time.
module.exports = async function notify({ recipient, sender, type, message, link }) {
  if (sender && String(sender) === String(recipient)) return null;
  const doc = await Notification.create({ recipient, sender, type, message, link });
  const full = await doc.populate({ path: 'sender', select: 'name username avatar role' });
  emitToUser(recipient, 'notification', full);
  return full;
};
