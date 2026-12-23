import { Router } from 'express';
import { asyncHandler, ok } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { getAnalytics, listRawTrades, buildPeriodReviewSummary, getUserSettings } from '../services/dataService.js';

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const filters = {
    from: req.query.from,
    to: req.query.to,
    instrument: req.query.instrument,
    session: req.query.session,
    account_id: req.query.account_id,
  };
  const analytics = await getAnalytics(req, filters);
  return ok(res, analytics);
}));

router.get('/period-summary', asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const [settings, trades] = await Promise.all([
    getUserSettings(req),
    listRawTrades(req, { from, to }, { includeScreenshots: false }),
  ]);
  const summary = buildPeriodReviewSummary(trades, settings?.starting_balance ?? 10000);
  return ok(res, { summary, trades });
}));

export default router;
