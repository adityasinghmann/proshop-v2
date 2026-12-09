import express from 'express';
import multer from 'multer';
import config from '../config/env.js';
import { protect, admin } from '../middleware/authMiddleware.js';
import asyncHandler from '../middleware/asyncHandler.js';
import { badRequest } from '../lib/httpError.js';
import { sniffImageType, storeImage } from '../services/storage.js';

const router = express.Router();

// Files stay in memory (bounded by fileSize) until their bytes are verified;
// the stored name is server-generated, so client filenames can't traverse paths.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.uploads.maxBytes, files: 1, fields: 5 },
});

router.post(
  '/',
  protect,
  admin,
  upload.single('image'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('No image file provided');
    const type = sniffImageType(req.file.buffer);
    if (!type) throw badRequest('Images only (jpg, png or webp)');
    const image = await storeImage(req.file.buffer, type);
    res.status(201).json({ message: 'Image uploaded successfully', image });
  })
);

export default router;
