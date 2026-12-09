import jwt from 'jsonwebtoken';
import config from '../config/env.js';

export const COOKIE_NAME = 'jwt';

const parseDurationMs = (value) => {
  const m = /^(\d+)([smhd])$/.exec(value);
  if (!m) return 7 * 24 * 3600 * 1000;
  const unit = { s: 1e3, m: 6e4, h: 3.6e6, d: 8.64e7 }[m[2]];
  return Number(m[1]) * unit;
};

// One source of truth for cookie flags so that logout clears the exact
// cookie login set (clearCookie must receive matching options).
export const cookieOptions = () => ({
  httpOnly: true,
  secure: config.isProd || config.cookieSameSite === 'none',
  sameSite: config.cookieSameSite,
  path: '/',
});

const generateToken = (res, userId) => {
  const token = jwt.sign({ userId: String(userId) }, config.jwt.secret, {
    algorithm: 'HS256',
    expiresIn: config.jwt.expiresIn,
  });
  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: parseDurationMs(config.jwt.expiresIn),
  });
};

export const clearToken = (res) =>
  res.clearCookie(COOKIE_NAME, cookieOptions());

export const verifyToken = (token) =>
  jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });

export default generateToken;
