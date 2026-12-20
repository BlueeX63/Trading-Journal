import { AppError } from '../utils/errors.js';

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err?.name === 'ZodError') {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  if (err?.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Screenshot exceeds 10 MB limit' : err.message;
    return res.status(400).json({ success: false, error: msg });
  }

  if (err instanceof AppError || err?.isOperational) {
    return res.status(err.statusCode || 400).json({
      success: false,
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  console.error('[EDGE JOURNAL API ERROR]', err);
  return res.status(500).json({
    success: false,
    error: 'Internal server error',
  });
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Endpoint not found: ${req.method} ${req.originalUrl}`,
  });
}
