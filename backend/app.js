import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import mongoSanitize from 'express-mongo-sanitize';
import pinoHttp from 'pino-http';
import logger from './lib/logger.js';
import config from './config/env.js';
import productRoutes from './routes/productRoutes.js';
import userRoutes from './routes/userRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import webhookRoutes from './routes/webhookRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { getPayPalConfig } from './controllers/orderController.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';
import { corsMiddleware, helmetMiddleware } from './middleware/security.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import { health, ready } from './controllers/healthController.js';

const REQUEST_ID = /^[\w-]{8,64}$/;

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  // Structured request logging with a request id that is echoed back in the
  // X-Request-Id header and in every error response.
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && REQUEST_ID.test(incoming)
            ? incoming
            : crypto.randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url.startsWith('/api/health') },
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500
          ? 'error'
          : res.statusCode >= 400
            ? 'warn'
            : 'info',
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    })
  );
  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(compression());

  app.get('/api/health', health);
  app.get('/api/ready', ready);

  app.use('/api', apiLimiter);
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  // Strip $-prefixed and dotted keys from body/query/params (NoSQL injection).
  app.use(mongoSanitize());

  app.use('/api/products', productRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/upload', uploadRoutes);
  app.use('/api/webhooks', webhookRoutes);
  app.use('/api/admin', adminRoutes);
  app.get('/api/config/paypal', getPayPalConfig);

  // Unknown API routes always get a JSON 404, never the SPA's index.html.
  app.use('/api', notFound);

  app.use(
    '/uploads',
    express.static(config.uploads.dir, { fallthrough: false })
  );

  if (config.isProd) {
    const dist = path.resolve('frontend', 'dist');
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

export default createApp;
