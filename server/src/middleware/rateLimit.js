const rateLimit = require('express-rate-limit');

const make = (limit, message) =>
  rateLimit({ windowMs: 15 * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false, message: { message } });

exports.authLimiter = make(40, 'Too many attempts. Please try again in a few minutes.');
// Looking up a person is exact-match only, and rate limited so accounts cannot be scraped.
exports.lookupLimiter = make(30, 'Too many lookups. Please try again in a few minutes.');
