import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { config } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import tradeRoutes from './routes/tradeRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import {
  settingsRouter,
  accountRouter,
  instrumentRouter,
  reviewRouter,
  utilityRouter,
} from './routes/resourceRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();

// Trust Render / reverse-proxy headers
app.set('trust proxy', 1);

function isOriginAllowed(origin) {
  // Allow server-to-server requests, curl, and Render health checks with no Origin header
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  return config.allowedOrigins.some((pattern) => {
    if (pattern === '*') return true;
    if (pattern.includes('*')) {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-zA-Z0-9-]+');
      return new RegExp(`^${escaped}$`).test(normalized);
    }
    return normalized === pattern;
  });
}

app.use(
  cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin)) return callback(null, true);
      return callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(compression({ threshold: 512 }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.json({
    success: true,
    service: 'EDGE JOURNAL API',
    health: '/api/health',
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    service: 'EDGE JOURNAL API',
    status: 'ok',
    env: config.nodeEnv,
    storage_mode: config.storageMode,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/settings', settingsRouter);
app.use('/api/accounts', accountRouter);
app.use('/api/instruments', instrumentRouter);
app.use('/api/reviews', reviewRouter);
app.use('/api', utilityRouter);

app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(
    `[EDGE JOURNAL] API listening on http://0.0.0.0:${config.port} (env=${config.nodeEnv}, storage_mode=${config.storageMode})`
  );
  console.log(`[EDGE JOURNAL] Allowed CORS origins: ${config.allowedOrigins.join(', ')}`);
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
