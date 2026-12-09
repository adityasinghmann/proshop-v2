import config from '../config/env.js';
import { HttpError } from '../lib/httpError.js';
import logger from '../lib/logger.js';

export const notFound = (req, _res, next) => {
  next(new HttpError(404, `Not found: ${req.method} ${req.originalUrl}`));
};

// Central error handler: maps known error types to proper status codes and
// never leaks stack traces or internal messages in production.
export const errorHandler = (err, req, res, _next) => {
  let status = 500;
  let message = 'Internal server error';
  let details;

  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
    details = err.details;
  } else if (err.name === 'ZodError') {
    status = 400;
    message = 'Validation failed';
    details = err.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({
      path: e.path,
      message: e.message,
    }));
  } else if (err.code === 11000) {
    status = 409;
    message = 'Duplicate value';
    details = Object.keys(err.keyValue ?? {}).map((k) => ({
      path: k,
      message: 'already exists',
    }));
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Payload too large';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body';
  } else if (err.name === 'MulterError') {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'File too large' : err.message;
  } else if (
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status < 500
  ) {
    status = err.status;
    message = err.expose ? err.message : message;
  }

  if (status >= 500) {
    (req.log ?? logger).error({ err }, 'Unhandled error');
    if (!config.isProd) message = err.message || message;
  }

  res.status(status).json({
    message,
    ...(details && { errors: details }),
    ...(req.id && { requestId: req.id }),
    ...(!config.isProd && status >= 500 && { stack: err.stack }),
  });
};
