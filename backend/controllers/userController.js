import bcrypt from 'bcryptjs';
import asyncHandler from '../middleware/asyncHandler.js';
import generateToken, { clearToken } from '../utils/generateToken.js';
import User from '../models/userModel.js';
import {
  badRequest,
  conflict,
  notFound,
  unauthorized,
} from '../lib/httpError.js';

const publicUser = (u) => ({
  _id: u._id,
  name: u.name,
  email: u.email,
  isAdmin: u.isAdmin,
});

// Used to equalise response time when the email is unknown, so login timing
// doesn't reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 10);

const ensureEmailFree = async (email, exceptId) => {
  if (
    await User.exists({ email, ...(exceptId && { _id: { $ne: exceptId } }) })
  ) {
    throw conflict('Email is already in use');
  }
};

// @desc    Auth user & get token
// @route   POST /api/users/auth
// @access  Public
export const authUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  const ok = user
    ? await user.matchPassword(password)
    : (await bcrypt.compare(password, DUMMY_HASH), false);
  if (!ok) throw unauthorized('Invalid email or password');

  generateToken(res, user._id);
  res.json(publicUser(user));
});

// @desc    Register a new user
// @route   POST /api/users
// @access  Public
export const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  await ensureEmailFree(email);
  const user = await User.create({ name, email, password });
  generateToken(res, user._id);
  res.status(201).json(publicUser(user));
});

// @desc    Logout user / clear cookie
// @route   POST /api/users/logout
// @access  Public
export const logoutUser = (_req, res) => {
  clearToken(res);
  res.status(200).json({ message: 'Logged out successfully' });
};

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
export const getUserProfile = (req, res) => {
  res.json(publicUser(req.user));
};

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
export const updateUserProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw notFound('User not found');
  const { name, email, password } = req.body;

  if (email && email !== user.email) await ensureEmailFree(email, user._id);
  if (name) user.name = name;
  if (email) user.email = email;
  if (password) user.password = password;

  res.json(publicUser(await user.save()));
});

// @desc    Get all users
// @route   GET /api/users
// @access  Private/Admin
export const getUsers = asyncHandler(async (_req, res) => {
  const users = await User.find({})
    .select('-password')
    .sort({ createdAt: -1 })
    .lean();
  res.json(users);
});

// @desc    Delete user
// @route   DELETE /api/users/:id
// @access  Private/Admin
export const deleteUser = asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    throw badRequest('You cannot delete your own account');
  }
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User not found');
  if (user.isAdmin) throw badRequest('Cannot delete an admin user');
  await User.deleteOne({ _id: user._id });
  res.json({ message: 'User removed' });
});

// @desc    Get user by ID
// @route   GET /api/users/:id
// @access  Private/Admin
export const getUserById = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');
  if (!user) throw notFound('User not found');
  res.json(user);
});

// @desc    Update user
// @route   PUT /api/users/:id
// @access  Private/Admin
export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User not found');
  const { name, email, isAdmin } = req.body;

  if (String(user._id) === String(req.user._id) && isAdmin === false) {
    throw badRequest('You cannot remove your own admin rights');
  }
  if (email && email !== user.email) await ensureEmailFree(email, user._id);
  if (name) user.name = name;
  if (email) user.email = email;
  if (typeof isAdmin === 'boolean') user.isAdmin = isAdmin;

  res.json(publicUser(await user.save()));
});
