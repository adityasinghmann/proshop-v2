import config from '../config/env.js';
import logger from '../lib/logger.js';
import { expireReservations } from '../controllers/orderController.js';

/**
 * Periodically cancels unpaid PayPal orders whose stock reservation expired,
 * returning the stock to the shelf. Safe to run on several instances: each
 * cancellation is an atomic conditional transition.
 */
export function startReservationSweeper({
  intervalMs = config.reservation.sweepSeconds * 1000,
} = {}) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await expireReservations({ log: logger });
    } catch (err) {
      logger.error({ err }, 'Reservation sweep failed');
    } finally {
      running = false;
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  tick();
  return () => clearInterval(timer);
}
