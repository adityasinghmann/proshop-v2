import express from 'express';
import { getAnalytics } from '../controllers/analyticsController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';
import { analyticsQuery } from '../validators/schemas.js';

const router = express.Router();

router.get(
  '/analytics',
  protect,
  admin,
  validate({ query: analyticsQuery }),
  getAnalytics
);

export default router;
