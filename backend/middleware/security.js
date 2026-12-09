import helmet from 'helmet';
import cors from 'cors';
import config from '../config/env.js';

const paypal = [
  'https://www.paypal.com',
  'https://*.paypal.com',
  'https://*.paypalobjects.com',
];

// CSP tuned for the SPA: self-hosted assets and fonts, PayPal's JS SDK and
// iframes, and Cloudinary-hosted product images.
export const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'", ...paypal],
      'frame-src': ["'self'", ...paypal],
      'connect-src': ["'self'", ...paypal],
      'img-src': [
        "'self'",
        'data:',
        'blob:',
        'https://res.cloudinary.com',
        ...paypal,
      ],
      'style-src': ["'self'", "'unsafe-inline'"],
      'font-src': ["'self'", 'data:'],
      'form-action': ["'self'", ...paypal],
      'upgrade-insecure-requests': config.isProd ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  // PayPal's popup checkout needs to talk back to the opener window.
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
});

// Only needed for split deploys (frontend on another origin). Same-origin
// deploys leave CLIENT_ORIGIN empty and CORS stays closed.
export const corsMiddleware = config.clientOrigins.length
  ? cors({ origin: config.clientOrigins, credentials: true })
  : (_req, _res, next) => next();
