import rateLimit from 'express-rate-limit';
import config from '../config/env.js';

const passthrough = (_req, _res, next) => next();

const make = (opts) =>
  config.rateLimitEnabled
    ? rateLimit({
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { message: 'Too many requests, please try again later.' },
        ...opts,
      })
    : passthrough;

// Broad limit for the whole API.
export const apiLimiter = make({ windowMs: 15 * 60 * 1000, limit: 600 });

// Brute-force protection for login: per IP + email, only failed attempts count.
export const loginLimiter = make({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `${req.ip}|${String(req.body?.email ?? '')
      .toLowerCase()
      .trim()}`,
});

export const registerLimiter = make({ windowMs: 60 * 60 * 1000, limit: 20 });
