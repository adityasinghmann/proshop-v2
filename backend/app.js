import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import config from './config/env.js';
import productRoutes from './routes/productRoutes.js';
import userRoutes from './routes/userRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import { getPayPalConfig } from './controllers/orderController.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api/products', productRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/upload', uploadRoutes);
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
