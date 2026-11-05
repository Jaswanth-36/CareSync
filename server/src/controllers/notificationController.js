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

exports.remove = async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids)) {
      return res.status(400).json({ error: 'Please provide an array of notification IDs' });
    }
    await Notification.deleteMany({ _id: { $in: ids }, recipient: req.user._id });
    res.json({ success: true, message: 'Notifications deleted' });
  } catch (err) {
    next(err);
  }
};