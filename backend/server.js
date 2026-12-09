import config from './config/env.js';
import logger from './lib/logger.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { startReservationSweeper } from './jobs/reservationSweeper.js';

async function main() {
  await connectDB(config.mongoUri);
  const app = createApp();
  const stopSweeper = startReservationSweeper();
  const server = app.listen(config.port, () =>
    logger.info({ port: config.port, env: config.env }, 'Server listening')
  );

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully');
    stopSweeper();
    const force = setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000);
    force.unref();
    server.close(async () => {
      await disconnectDB().catch(() => {});
      logger.info('Shutdown complete');
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
