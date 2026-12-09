import mongoose from 'mongoose';
import { dbState } from '../config/db.js';

const startedAt = new Date();
const version = process.env.npm_package_version ?? '3.0.0';

// Liveness: the process is up. Used by Render/Docker health checks.
export const health = (_req, res) => {
  res.json({
    status: 'ok',
    version,
    uptimeSeconds: Math.round(process.uptime()),
    startedAt,
    db: dbState(),
  });
};

// Readiness: the app can serve traffic (database reachable).
export const ready = async (_req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) throw new Error('not connected');
    await mongoose.connection.db.admin().ping();
    res.json({ status: 'ready', db: 'connected' });
  } catch {
    res.status(503).json({ status: 'unavailable', db: dbState() });
  }
};
