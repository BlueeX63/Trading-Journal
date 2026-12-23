import { Router } from 'express';
import multer from 'multer';
import { asyncHandler, ok, AppError } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { tradeSchema } from '../validators/schemas.js';
import {
  listRawTrades,
  getTradeById,
  createTrade,
  updateTrade,
  deleteTrade,
  saveScreenshot,
  deleteScreenshot,
  getLocalScreenshotFile,
} from '../services/dataService.js';
import { config } from '../config/env.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new AppError('Only PNG, JPEG, WebP, and GIF images are allowed', 400));
    }
    cb(null, true);
  },
});

router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => {
  const filters = {
    from: req.query.from,
    to: req.query.to,
    instrument: req.query.instrument,
    session: req.query.session,
    setup: req.query.setup,
    status: req.query.status,
    result: req.query.result,
    direction: req.query.direction,
    account_id: req.query.account_id,
    search: req.query.search,
    sortBy: req.query.sortBy,
    sortDir: req.query.sortDir,
  };
  const includeScreenshots = req.query.includeScreenshots !== 'false';
  const trades = await listRawTrades(req, filters, { includeScreenshots });
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  const total = trades.length;
  const start = (page - 1) * limit;
  const paged = req.query.page ? trades.slice(start, start + limit) : trades;

  return ok(res, paged, { total, page, limit, total_pages: Math.ceil(total / limit) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const trade = await getTradeById(req, req.params.id);
  return ok(res, trade);
}));

router.post('/', asyncHandler(async (req, res) => {
  const validated = tradeSchema.parse(req.body);
  const created = await createTrade(req, validated);
  return ok(res, created, undefined, 201);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const validated = tradeSchema.parse(req.body);
  const updated = await updateTrade(req, req.params.id, validated);
  return ok(res, updated);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const result = await deleteTrade(req, req.params.id);
  return ok(res, result);
}));

// Screenshots
router.post('/:id/screenshots', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('No image file uploaded', 400);
  const category = ['before_entry', 'entry', 'exit', 'additional'].includes(req.body.category)
    ? req.body.category
    : 'entry';
  const caption = req.body.caption ? String(req.body.caption).trim() : null;
  const saved = await saveScreenshot(req, req.params.id, req.file, category, caption);
  return ok(res, saved, undefined, 201);
}));

router.put('/:id/screenshots/:screenshotId', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('No replacement image uploaded', 400);
  const category = ['before_entry', 'entry', 'exit', 'additional'].includes(req.body.category)
    ? req.body.category
    : 'entry';
  const caption = req.body.caption ? String(req.body.caption).trim() : null;
  const saved = await saveScreenshot(req, req.params.id, req.file, category, caption, req.params.screenshotId);
  return ok(res, saved);
}));

router.delete('/:id/screenshots/:screenshotId', asyncHandler(async (req, res) => {
  const result = await deleteScreenshot(req, req.params.id, req.params.screenshotId);
  return ok(res, result);
}));

router.get('/:id/screenshots/:screenshotId/file', asyncHandler(async (req, res) => {
  if (config.storageMode === 'supabase') {
    throw new AppError('Use signed URLs in Supabase mode', 400);
  }
  const { fullPath, mimeType } = getLocalScreenshotFile(req, req.params.id, req.params.screenshotId);
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.sendFile(fullPath);
}));

export default router;
