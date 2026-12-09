import asyncHandler from '../middleware/asyncHandler.js';
import Product from '../models/productModel.js';
import Order from '../models/orderModel.js';
import config from '../config/env.js';
import { escapeRegex } from '../lib/escapeRegex.js';
import { conflict, forbidden, notFound } from '../lib/httpError.js';
import { removeStoredImage } from '../services/storage.js';

const LIST_FIELDS = '-reviews -user';

// @desc    Fetch all products (paginated, optional keyword search)
// @route   GET /api/products?keyword=&pageNumber=
// @access  Public
export const getProducts = asyncHandler(async (req, res) => {
  const pageSize = config.pageSize;
  const { keyword, pageNumber: page } = req.query;

  const filter = keyword
    ? { name: { $regex: escapeRegex(keyword), $options: 'i' } }
    : {};

  const [count, products] = await Promise.all([
    Product.countDocuments(filter),
    Product.find(filter)
      .select(LIST_FIELDS)
      .sort({ createdAt: -1 })
      .limit(pageSize)
      .skip(pageSize * (page - 1))
      .lean(),
  ]);

  res.json({ products, page, pages: Math.max(1, Math.ceil(count / pageSize)) });
});

// @desc    Fetch single product
// @route   GET /api/products/:id
// @access  Public
export const getProductById = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id).select('-user').lean();
  if (!product) throw notFound('Product not found');
  res.json(product);
});

// @desc    Create a product (draft with sample values)
// @route   POST /api/products
// @access  Private/Admin
export const createProduct = asyncHandler(async (req, res) => {
  const product = await Product.create({
    name: 'Sample name',
    price: 0,
    user: req.user._id,
    image: '/images/sample.svg',
    brand: 'Sample brand',
    category: 'Sample category',
    countInStock: 0,
    numReviews: 0,
    description: 'Sample description',
  });
  res.status(201).json(product);
});

// @desc    Update a product (validated partial update)
// @route   PUT /api/products/:id
// @access  Private/Admin
export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw notFound('Product not found');
  const previousImage = product.image;
  product.set(req.body);
  const updated = await product.save();
  if (req.body.image && req.body.image !== previousImage) {
    await removeStoredImage(previousImage, req.log);
  }
  res.json(updated);
});

// @desc    Delete a product
// @route   DELETE /api/products/:id
// @access  Private/Admin
export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw notFound('Product not found');
  await removeStoredImage(product.image, req.log);
  res.json({ message: 'Product removed' });
});

// @desc    Create new review (verified buyers only, one per user)
// @route   POST /api/products/:id/reviews
// @access  Private
export const createProductReview = asyncHandler(async (req, res) => {
  const { rating, comment } = req.body;
  const productId = req.params.id;

  if (!(await Product.exists({ _id: productId })))
    throw notFound('Product not found');

  const purchased = await Order.exists({
    user: req.user._id,
    isPaid: true,
    'orderItems.product': productId,
  });
  if (!purchased)
    throw forbidden('Only customers who bought this product can review it');

  // Atomic "one review per user": the push only matches if this user has no
  // review yet, so two parallel requests cannot both succeed.
  const pushed = await Product.updateOne(
    { _id: productId, 'reviews.user': { $ne: req.user._id } },
    {
      $push: {
        reviews: { name: req.user.name, rating, comment, user: req.user._id },
      },
    },
    { runValidators: true }
  );
  if (pushed.modifiedCount !== 1) throw conflict('Product already reviewed');

  await Product.updateOne({ _id: productId }, [
    {
      $set: {
        numReviews: { $size: '$reviews' },
        rating: { $round: [{ $ifNull: [{ $avg: '$reviews.rating' }, 0] }, 2] },
      },
    },
  ]);

  res.status(201).json({ message: 'Review added' });
});

// @desc    Get top rated products
// @route   GET /api/products/top
// @access  Public
export const getTopProducts = asyncHandler(async (_req, res) => {
  const products = await Product.find({})
    .select(LIST_FIELDS)
    .sort({ rating: -1, numReviews: -1 })
    .limit(3)
    .lean();
  res.json(products);
});
