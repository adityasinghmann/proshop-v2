import express from 'express';
import {
  authUser,
  registerUser,
  logoutUser,
  getUserProfile,
  updateUserProfile,
  getUsers,
  deleteUser,
  getUserById,
  updateUser,
} from '../controllers/userController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import checkObjectId from '../middleware/checkObjectId.js';
import { validate } from '../middleware/validate.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimiters.js';
import {
  adminUpdateUserBody,
  loginBody,
  registerBody,
  updateProfileBody,
} from '../validators/schemas.js';

const router = express.Router();

router
  .route('/')
  .post(registerLimiter, validate({ body: registerBody }), registerUser)
  .get(protect, admin, getUsers);
router.post('/auth', loginLimiter, validate({ body: loginBody }), authUser);
router.post('/logout', logoutUser);
router
  .route('/profile')
  .get(protect, getUserProfile)
  .put(protect, validate({ body: updateProfileBody }), updateUserProfile);
router
  .route('/:id')
  .delete(protect, admin, checkObjectId, deleteUser)
  .get(protect, admin, checkObjectId, getUserById)
  .put(
    protect,
    admin,
    checkObjectId,
    validate({ body: adminUpdateUserBody }),
    updateUser
  );

export default router;
