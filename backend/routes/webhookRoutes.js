import express from 'express';
import { paypalWebhook } from '../controllers/webhookController.js';

const router = express.Router();

router.post('/paypal', paypalWebhook);

export default router;
