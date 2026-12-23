import { Router } from 'express';
import { asyncHandler, ok, AppError } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import {
  settingsSchema,
  accountSchema,
  instrumentSchema,
  reviewSchema,
} from '../validators/schemas.js';
import {
  getBootstrap,
  getUserSettings,
  updateUserSettings,
  listAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  listInstruments,
  upsertInstrument,
  deleteInstrument,
  listReviews,
  upsertWeeklyReview,
  upsertMonthlyReview,
  listRawTrades,
  createTrade,
  hasDemoTrades,
  clearDemoTrades,
} from '../services/dataService.js';
import { buildDemoTrades } from '../utils/demoSeed.js';
import { config } from '../config/env.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);
settingsRouter.get('/', asyncHandler(async (req, res) => ok(res, await getUserSettings(req))));
settingsRouter.put('/', asyncHandler(async (req, res) => {
  const parsed = settingsSchema.parse(req.body);
  return ok(res, await updateUserSettings(req, parsed));
}));

export const accountRouter = Router();
accountRouter.use(requireAuth);
accountRouter.get('/', asyncHandler(async (req, res) => ok(res, await listAccounts(req))));
accountRouter.post('/', asyncHandler(async (req, res) => {
  const parsed = accountSchema.parse(req.body);
  return ok(res, await createAccount(req, parsed), undefined, 201);
}));
accountRouter.put('/:id', asyncHandler(async (req, res) => {
  const parsed = accountSchema.partial().parse(req.body);
  return ok(res, await updateAccount(req, req.params.id, parsed));
}));
accountRouter.delete('/:id', asyncHandler(async (req, res) => ok(res, await deleteAccount(req, req.params.id))));

export const instrumentRouter = Router();
instrumentRouter.use(requireAuth);
instrumentRouter.get('/', asyncHandler(async (req, res) => ok(res, await listInstruments(req))));
instrumentRouter.post('/', asyncHandler(async (req, res) => {
  const parsed = instrumentSchema.parse(req.body);
  return ok(res, await upsertInstrument(req, parsed), undefined, 201);
}));
instrumentRouter.put('/:id', asyncHandler(async (req, res) => {
  const parsed = instrumentSchema.parse(req.body);
  return ok(res, await upsertInstrument(req, parsed, req.params.id));
}));
instrumentRouter.delete('/:id', asyncHandler(async (req, res) => ok(res, await deleteInstrument(req, req.params.id))));

export const reviewRouter = Router();
reviewRouter.use(requireAuth);
reviewRouter.get('/weekly', asyncHandler(async (req, res) => ok(res, await listReviews(req, 'weekly'))));
reviewRouter.put('/weekly/:weekStart', asyncHandler(async (req, res) => {
  const { weekStart } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) throw new AppError('Invalid weekStart date', 400);
  const start = new Date(`${weekStart}T00:00:00Z`);
  const end = new Date(start.getTime() + 6 * 86400000);
  const weekEnd = end.toISOString().slice(0, 10);
  const isoWeek = req.body.iso_week || weekStart;
  const reflection = reviewSchema.parse(req.body);
  return ok(res, await upsertWeeklyReview(req, weekStart, weekEnd, isoWeek, reflection));
}));

reviewRouter.get('/monthly', asyncHandler(async (req, res) => ok(res, await listReviews(req, 'monthly'))));
reviewRouter.put('/monthly/:monthKey', asyncHandler(async (req, res) => {
  const { monthKey } = req.params;
  if (!/^\d{4}-\d{2}$/.test(monthKey)) throw new AppError('Invalid monthKey (expected YYYY-MM)', 400);
  const reflection = reviewSchema.parse(req.body);
  return ok(res, await upsertMonthlyReview(req, monthKey, reflection));
}));

export const utilityRouter = Router();
utilityRouter.use(requireAuth);

// Combined startup endpoint: eliminates 4 sequential roundtrips on app load
utilityRouter.get('/bootstrap', asyncHandler(async (req, res) => {
  return ok(res, await getBootstrap(req));
}));

utilityRouter.get('/export/json', asyncHandler(async (req, res) => {
  const [settings, accounts, instruments, trades, weeklyReviews, monthlyReviews] = await Promise.all([
    getUserSettings(req),
    listAccounts(req),
    listInstruments(req),
    listRawTrades(req),
    listReviews(req, 'weekly'),
    listReviews(req, 'monthly'),
  ]);
  const backup = {
    exported_at: new Date().toISOString(),
    app: 'EDGE JOURNAL',
    storage_mode: config.storageMode,
    settings,
    accounts,
    instruments,
    trades,
    weekly_reviews: weeklyReviews,
    monthly_reviews: monthlyReviews,
  };
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="edge-journal-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  return res.send(JSON.stringify(backup, null, 2));
}));

utilityRouter.get('/export/csv', asyncHandler(async (req, res) => {
  const trades = await listRawTrades(req, {}, { includeScreenshots: false });
  const headers = [
    'trade_ref', 'trade_date', 'instrument', 'direction', 'session', 'status',
    'entry_model', 'htf_bias', 'entry_timeframe', 'entry_price', 'stop_loss', 'take_profit',
    'exit_price', 'lot_size', 'commission', 'swap', 'planned_rr', 'actual_r', 'net_pnl', 'result',
  ];
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    headers.join(','),
    ...trades.map((t) => [
      t.trade_ref, t.trade_date, t.instrument, t.direction, t.session, t.status,
      t.entry_model, t.htf_bias, t.entry_timeframe, t.entry_price, t.stop_loss, t.take_profit,
      t.computed.weighted_exit_price ?? t.exit_price, t.lot_size, t.computed.total_commission, t.computed.total_swap,
      t.computed.planned_rr, t.computed.actual_r, t.computed.net_pnl, t.computed.result,
    ].map(esc).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="edge-journal-trades-${new Date().toISOString().slice(0, 10)}.csv"`);
  return res.send(lines.join('\n'));
}));

utilityRouter.post('/demo/load', asyncHandler(async (req, res) => {
  const [accounts, settings, alreadyLoaded] = await Promise.all([
    listAccounts(req),
    getUserSettings(req),
    hasDemoTrades(req),
  ]);
  if (alreadyLoaded) {
    throw new AppError('Demo dataset is already loaded. Clear it first before reloading.', 409);
  }
  const defaultAcc = accounts.find((a) => a.is_default) || accounts[0];
  const demoTrades = buildDemoTrades(defaultAcc?.id || null, settings?.starting_balance ?? 10000);
  // Insert sequentially to preserve deterministic EJ-xxxxxx ordering, but skip full re-hydration
  let loadedCount = 0;
  for (const t of demoTrades) {
    await createTrade(req, { ...t, is_demo: true }, { skipHydrate: true });
    loadedCount += 1;
  }
  return ok(res, { loaded_count: loadedCount }, undefined, 201);
}));

utilityRouter.delete('/demo/clear', asyncHandler(async (req, res) => {
  return ok(res, await clearDemoTrades(req));
}));
