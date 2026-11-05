// Must run after `protect`. The flag is read from the database on every request, so removing
// someone's admin rights (or suspending them) takes effect immediately - not when their token expires.
module.exports = function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin) return res.status(403).json({ message: 'Administrator access only' });
  next();
};
