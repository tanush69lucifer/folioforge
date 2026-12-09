const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const handler = (code, message) => (req, res, next, options) =>
  res.status(429).json({
    success: false,
    error: { code, message, details: { retryAfterSeconds: Math.ceil(options.windowMs / 1000) } },
  });

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: handler('TOO_MANY_ATTEMPTS', 'Too many auth attempts. Try again in 15 minutes.'),
});

const previewLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: () => env.PREVIEW_LIMIT_PER_HOUR,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: handler('PREVIEW_LIMIT', `Visitors can preview ${env.PREVIEW_LIMIT_PER_HOUR} portfolios per hour. Sign up for unlimited generation.`),
});

/** Per-user limit on generations (keyed by user id, falls back to IP). */
const generationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => (req.user ? `u:${req.user._id}` : `ip:${req.ip}`),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: handler('GENERATION_LIMIT', 'Generation limit reached (20/hour). Try again later.'),
});

const eventLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false });

module.exports = { authLimiter, previewLimiter, generationLimiter, eventLimiter };
