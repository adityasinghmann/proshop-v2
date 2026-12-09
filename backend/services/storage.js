import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import config from '../config/env.js';
import logger from '../lib/logger.js';

// Cloudinary when CLOUDINARY_URL is set (production: images survive
// redeploys on ephemeral disks); local UPLOADS_DIR otherwise (dev/tests).
export const usingCloudinary = () => Boolean(config.uploads.cloudinaryUrl);

if (usingCloudinary()) {
  cloudinary.config({ secure: true }); // credentials come from CLOUDINARY_URL
}

/** Cloudinary public_id from a delivery URL inside our folder, else null. */
export function cloudinaryPublicId(url) {
  const m =
    /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/(?:[^/]+\/)*?(?:v\d+\/)?([^?#]+)\.(?:jpg|jpeg|png|webp)$/.exec(
      url ?? ''
    );
  if (!m || !m[1].startsWith(`${config.uploads.cloudinaryFolder}/`))
    return null;
  return m[1];
}

const uploadToCloudinary = (buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: config.uploads.cloudinaryFolder,
        public_id: crypto.randomUUID(),
        resource_type: 'image',
        overwrite: false,
        // normalise: cap size, strip metadata, auto format/quality on delivery
        transformation: [{ width: 1600, height: 1600, crop: 'limit' }],
      },
      (err, result) => (err ? reject(err) : resolve(result.secure_url))
    );
    stream.end(buffer);
  });

// Detects the real image type from magic bytes instead of trusting the
// client's filename or Content-Type.
export function sniffImageType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'png';
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'webp';
  return null;
}

/** Stores an image buffer and returns its public URL. */
export async function storeImage(buffer, ext) {
  if (usingCloudinary()) return uploadToCloudinary(buffer);
  const name = `${crypto.randomUUID()}.${ext}`;
  await fs.mkdir(config.uploads.dir, { recursive: true });
  await fs.writeFile(path.join(config.uploads.dir, name), buffer, {
    flag: 'wx',
  });
  return `/uploads/${name}`;
}

/** Best-effort removal of an image we stored earlier. */
export async function removeStoredImage(url, log = logger) {
  try {
    const publicId = usingCloudinary() && cloudinaryPublicId(url);
    if (publicId) {
      await cloudinary.uploader.destroy(publicId, { invalidate: true });
      return;
    }
    const m = /^\/uploads\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/.exec(url ?? '');
    if (m) await fs.unlink(path.join(config.uploads.dir, m[1]));
  } catch (err) {
    if (err.code !== 'ENOENT') log.warn({ err, url }, 'Failed to remove image');
  }
}
