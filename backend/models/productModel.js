import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, maxlength: 1000 },
    user: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
  },
  { timestamps: true }
);

const productSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    image: { type: String, required: true, maxlength: 500 },
    brand: { type: String, required: true, trim: true, maxlength: 60 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, required: true, maxlength: 5000 },
    reviews: [reviewSchema],
    rating: { type: Number, required: true, default: 0, min: 0, max: 5 },
    numReviews: { type: Number, required: true, default: 0, min: 0 },
    price: { type: Number, required: true, default: 0, min: 0 },
    countInStock: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'countInStock cannot be negative'],
      validate: Number.isInteger,
    },
  },
  { timestamps: true }
);

productSchema.index({ rating: -1 });
productSchema.index({ category: 1 });
productSchema.index({ createdAt: -1 });

const Product = mongoose.model('Product', productSchema);

export default Product;
