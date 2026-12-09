import asyncHandler from './asyncHandler.js';
import User from '../models/userModel.js';
import { forbidden, unauthorized } from '../lib/httpError.js';
import { COOKIE_NAME, verifyToken } from '../utils/generateToken.js';

// User must be authenticated (JWT in httpOnly cookie)
export const protect = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw unauthorized('Not authorized, no token');

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    throw unauthorized('Not authorized, token failed');
  }

  const user = await User.findById(decoded.userId).select('-password');
  if (!user) throw unauthorized('Not authorized, user no longer exists');

  req.user = user;
  next();
});

// User must be an admin (authenticated but not allowed => 403)
export const admin = (req, _res, next) => {
  if (req.user?.isAdmin) return next();
  next(forbidden('Not authorized as an admin'));
};
