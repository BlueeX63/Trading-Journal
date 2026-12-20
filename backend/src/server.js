import express from 'express';
import cors from 'cors';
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

app.use(
  cors({
    origin: [config.frontendOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    service: 'EDGE JOURNAL API',
    status: 'ok',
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

app.listen(config.port, () => {
  console.log(
    `[EDGE JOURNAL] API listening on http://localhost:${config.port} (storage_mode=${config.storageMode})`
  );
});
