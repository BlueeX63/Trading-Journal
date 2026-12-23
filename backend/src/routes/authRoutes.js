import { Router } from 'express';
import { config } from '../config/env.js';
import { asyncHandler, AppError, ok } from '../utils/errors.js';
import { authSignupSchema, authLoginSchema } from '../validators/schemas.js';
import { readLocalDb, writeLocalDb, ensureUserDefaults, uid } from '../db/localStore.js';
import { hashPassword, verifyPassword, signToken } from '../utils/localAuth.js';
import { getPublicSupabaseClient } from '../db/supabaseClient.js';
import { requireAuth, evictAuthToken } from '../middleware/auth.js';

const router = Router();

router.post('/signup', asyncHandler(async (req, res) => {
  const input = authSignupSchema.parse(req.body);
  const email = input.email.toLowerCase().trim();
  const fullName = input.full_name || email.split('@')[0];

  if (config.storageMode === 'supabase') {
    const sb = getPublicSupabaseClient();
    const { data, error } = await sb.auth.signUp({
      email,
      password: input.password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw new AppError(error.message, 400);
    return ok(res, {
      user: data.user ? { id: data.user.id, email: data.user.email, full_name: fullName } : null,
      token: data.session?.access_token || null,
      refresh_token: data.session?.refresh_token || null,
      confirmation_required: !data.session,
      mode: 'supabase',
    }, undefined, 201);
  }

  const db = readLocalDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    throw new AppError('An account with this email already exists', 409);
  }
  const user = {
    id: uid(),
    email,
    full_name: fullName,
    password_hash: hashPassword(input.password),
    created_at: new Date().toISOString(),
  };
  db.users.push(user);
  ensureUserDefaults(db, user);
  writeLocalDb(db);
  const token = signToken({ sub: user.id, email: user.email });
  return ok(res, {
    user: { id: user.id, email: user.email, full_name: user.full_name },
    token,
    confirmation_required: false,
    mode: 'local',
  }, undefined, 201);
}));

router.post('/login', asyncHandler(async (req, res) => {
  const input = authLoginSchema.parse(req.body);
  const email = input.email.toLowerCase().trim();

  if (config.storageMode === 'supabase') {
    const sb = getPublicSupabaseClient();
    const { data, error } = await sb.auth.signInWithPassword({
      email,
      password: input.password,
    });
    if (error) throw new AppError(error.message, 401);
    return ok(res, {
      user: {
        id: data.user.id,
        email: data.user.email,
        full_name: data.user.user_metadata?.full_name || email.split('@')[0],
      },
      token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      mode: 'supabase',
    });
  }

  const db = readLocalDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !verifyPassword(input.password, user.password_hash)) {
    throw new AppError('Invalid email or password', 401);
  }
  ensureUserDefaults(db, user);
  writeLocalDb(db);
  const token = signToken({ sub: user.id, email: user.email });
  return ok(res, {
    user: { id: user.id, email: user.email, full_name: user.full_name },
    token,
    mode: 'local',
  });
}));

router.post('/refresh', asyncHandler(async (req, res) => {
  const refreshToken = String(req.body?.refresh_token || '').trim();
  if (!refreshToken) throw new AppError('Refresh token required', 401);

  if (config.storageMode === 'supabase') {
    const sb = getPublicSupabaseClient();
    const { data, error } = await sb.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data?.session?.access_token) {
      throw new AppError('Session expired — please sign in again', 401);
    }
    return ok(res, {
      user: {
        id: data.user.id,
        email: data.user.email,
        full_name: data.user.user_metadata?.full_name || data.user.email?.split('@')[0],
      },
      token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      mode: 'supabase',
    });
  }

  throw new AppError('Refresh not supported in local mode', 401);
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  return ok(res, {
    user: req.user,
    mode: config.storageMode,
  });
}));

router.post('/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  evictAuthToken(token);
  return ok(res, { logged_out: true });
});

export default router;
