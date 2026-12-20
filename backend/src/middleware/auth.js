import { config } from '../config/env.js';
import { verifyToken } from '../utils/localAuth.js';
import { readLocalDb } from '../db/localStore.js';
import { getPublicSupabaseClient, getUserSupabaseClient } from '../db/supabaseClient.js';
import { AppError } from '../utils/errors.js';

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    // Allow signed screenshot <img> tag fetches via query token when header unavailable
    if (!token && req.query?.token && req.path.includes('/file')) {
      token = String(req.query.token);
    }

    if (!token) {
      return next(new AppError('Authentication required', 401));
    }

    if (config.storageMode === 'supabase') {
      const publicClient = getPublicSupabaseClient();
      const { data, error } = await publicClient.auth.getUser(token);
      if (error || !data?.user) {
        return next(new AppError('Invalid or expired session token', 401));
      }
      req.user = {
        id: data.user.id,
        email: data.user.email,
        full_name: data.user.user_metadata?.full_name || data.user.email?.split('@')[0],
      };
      req.accessToken = token;
      req.supabase = getUserSupabaseClient(token);
      return next();
    }

    // Local persistence mode
    const payload = verifyToken(token);
    if (!payload?.sub) {
      return next(new AppError('Invalid or expired authentication token', 401));
    }
    const db = readLocalDb();
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user) {
      return next(new AppError('User account not found', 401));
    }
    req.user = {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
    };
    req.accessToken = token;
    return next();
  } catch (err) {
    return next(err);
  }
}
