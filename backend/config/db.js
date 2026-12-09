import mongoose from 'mongoose';
import logger from '../lib/logger.js';

mongoose.set('strictQuery', true);

export async function connectDB(uri) {
  mongoose.connection.on('disconnected', () =>
    logger.warn('MongoDB disconnected')
  );
  mongoose.connection.on('reconnected', () =>
    logger.info('MongoDB reconnected')
  );
  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
  });
  logger.info({ host: conn.connection.host }, 'MongoDB connected');
  return conn;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

export const dbState = () =>
  ['disconnected', 'connected', 'connecting', 'disconnecting'][
    mongoose.connection.readyState
  ] ?? 'unknown';
