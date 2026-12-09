import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import config from '../config/env.js';
import logger from '../lib/logger.js';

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
    const m = /^\/uploads\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/.exec(url ?? '');
    if (m) await fs.unlink(path.join(config.uploads.dir, m[1]));
  } catch (err) {
    if (err.code !== 'ENOENT') log.warn({ err, url }, 'Failed to remove image');
  }
}
