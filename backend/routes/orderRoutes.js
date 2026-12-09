import express from 'express';
import {
  addOrderItems,
  getMyOrders,
  getOrderById,
  createPayPalOrder,
  updateOrderToPaid,
  updateOrderToDelivered,
  getOrders,
} from '../controllers/orderController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import checkObjectId from '../middleware/checkObjectId.js';
import { validate } from '../middleware/validate.js';
import {
  createOrderBody,
  paginationQuery,
  payOrderBody,
} from '../validators/schemas.js';

const router = express.Router();

router
  .route('/')
  .post(protect, validate({ body: createOrderBody }), addOrderItems)
  .get(protect, admin, validate({ query: paginationQuery }), getOrders);
router.get('/mine', protect, validate({ query: paginationQuery }), getMyOrders);
router.get('/:id', protect, checkObjectId, getOrderById);
router.post('/:id/paypal', protect, checkObjectId, createPayPalOrder);
router.put(
  '/:id/pay',
  protect,
  checkObjectId,
  validate({ body: payOrderBody }),
  updateOrderToPaid
);
router.put(
  '/:id/deliver',
  protect,
  admin,
  checkObjectId,
  updateOrderToDelivered
);

export default router;
