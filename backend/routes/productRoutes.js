import express from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  createProductReview,
  getTopProducts,
} from '../controllers/productController.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import checkObjectId from '../middleware/checkObjectId.js';
import { validate } from '../middleware/validate.js';
import {
  productListQuery,
  reviewBody,
  updateProductBody,
} from '../validators/schemas.js';

const router = express.Router();

router
  .route('/')
  .get(validate({ query: productListQuery }), getProducts)
  .post(protect, admin, createProduct);
router.get('/top', getTopProducts);
router.post(
  '/:id/reviews',
  protect,
  checkObjectId,
  validate({ body: reviewBody }),
  createProductReview
);
router
  .route('/:id')
  .get(checkObjectId, getProductById)
  .put(
    protect,
    admin,
    checkObjectId,
    validate({ body: updateProductBody }),
    updateProduct
  )
  .delete(protect, admin, checkObjectId, deleteProduct);

export default router;
