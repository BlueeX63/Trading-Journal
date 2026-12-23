import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { verifyToken } from '../utils/localAuth.js';
import { readLocalDb } from '../db/localStore.js';
import { getPublicSupabaseClient, getUserSupabaseClient } from '../db/supabaseClient.js';
import { authTokenCache } from '../utils/cache.js';
import { AppError } from '../utils/errors.js';

const AUTH_CACHE_TTL_MS = 60 * 1000; // 60s cache avoids remote auth HTTP call on every request

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getJwtExpMs(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function evictAuthToken(token) {
  if (!token) return;
  authTokenCache.delete(hashToken(token));
}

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
      const expMs = getJwtExpMs(token);
      if (expMs !== null && expMs <= Date.now()) {
        return next(new AppError('Invalid or expired session token', 401));
      }

      const cacheKey = hashToken(token);
      let user = authTokenCache.get(cacheKey);

      if (!user) {
        const publicClient = getPublicSupabaseClient();
        const { data, error } = await publicClient.auth.getUser(token);
        if (error || !data?.user) {
          return next(new AppError('Invalid or expired session token', 401));
        }
        user = {
          id: data.user.id,
          email: data.user.email,
          full_name: data.user.user_metadata?.full_name || data.user.email?.split('@')[0],
        };
        const ttl = expMs !== null ? Math.min(AUTH_CACHE_TTL_MS, Math.max(0, expMs - Date.now() - 2000)) : AUTH_CACHE_TTL_MS;
        authTokenCache.set(cacheKey, user, ttl);
      }

      req.user = user;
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
