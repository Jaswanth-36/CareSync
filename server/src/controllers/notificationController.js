const Notification = require('../models/Notification');

exports.list = async (req, res) => {
  const items = await Notification.find({ recipient: req.user._id })
    .sort({ createdAt: -1 })
    .limit(60)
    .populate('sender', 'name username avatar role');
  res.json(items);
};

exports.unreadCount = async (req, res) => {
  res.json({ count: await Notification.countDocuments({ recipient: req.user._id, read: false }) });
};

exports.readAll = async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, read: false }, { read: true });
  res.json({ ok: true });
};
