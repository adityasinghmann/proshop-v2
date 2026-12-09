import { Types } from 'mongoose';
import { badRequest } from '../lib/httpError.js';

export const isObjectId = (id) =>
  typeof id === 'string' &&
  Types.ObjectId.isValid(id) &&
  String(new Types.ObjectId(id)) === id.toLowerCase();

// Rejects malformed ids with 400 before they reach a query (avoids CastError
// 500s and the 12-char-string false positives of mongoose.isValidObjectId).
export default function checkObjectId(req, _res, next) {
  if (!isObjectId(req.params.id)) {
    return next(
      badRequest(`Invalid id: ${String(req.params.id).slice(0, 40)}`)
    );
  }
  next();
}
