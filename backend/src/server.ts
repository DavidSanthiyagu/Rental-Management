import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config.js';
import { pool } from './db.js';
import { authRoutes } from './routes/auth.js';
import { syncRoutes } from './routes/sync.js';
import { entitlementRoutes } from './routes/entitlements.js';
import { adminRoutes } from './routes/admin.js';
import { ownerRoutes } from './routes/owner.js';

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: config.corsOrigin.split(',').map((s) => s.trim()),
  credentials: true,
});

app.get('/health', async () => {
  let dbOk = false;
  try {
    await pool.query('SELECT 1');
    dbOk = true;
  } catch {
    dbOk = false;
  }
  return {
    status: dbOk ? 'ok' : 'degraded',
    db: dbOk ? 'connected' : 'disconnected',
    serverTime: new Date().toISOString(),
  };
});

await app.register(authRoutes);
await app.register(syncRoutes);
await app.register(entitlementRoutes);
await app.register(ownerRoutes);
await app.register(adminRoutes);

app.listen({ port: config.port, host: config.host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
