import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config/env.js';
import { readLocalDb, writeLocalDb, nextLocalTradeRef, ensureUserDefaults, uid } from '../db/localStore.js';
import {
  DEFAULT_INSTRUMENTS,
  enrichTrade,
  calculatePortfolioStats,
  breakdownBy,
  analyzePsychology,
} from '../../../shared/financeEngine.js';
import {
  dataCache,
  signedUrlCache,
  userKey,
  invalidateUserData,
  invalidateUserTrades,
} from '../utils/cache.js';
import { AppError } from '../utils/errors.js';

const META_TTL_MS = 60 * 1000;        // settings, accounts, instruments
const ANALYTICS_TTL_MS = 30 * 1000;   // computed analytics & trade lists
const SIGNED_URL_TTL_MS = 45 * 60 * 1000; // 45m cache for 60m Supabase signed URLs

function buildInstrumentsMap(instrumentsList) {
  const map = {};
  for (const inst of DEFAULT_INSTRUMENTS) {
    map[inst.symbol.toUpperCase()] = inst;
  }
  for (const inst of instrumentsList || []) {
    map[String(inst.symbol).toUpperCase()] = inst;
  }
  return map;
}

/**
 * Batch-resolve Supabase signed URLs with in-memory caching.
 * Replaces N×M individual roundtrips with at most ONE `createSignedUrls` call.
 */
async function resolveSignedScreenshotUrls(supabase, rawScreenshots) {
  if (!rawScreenshots?.length) return [];
  const missingPaths = [];
  const uniqueMissing = new Set();

  for (const s of rawScreenshots) {
    if (!s?.storage_path) continue;
    if (signedUrlCache.get(s.storage_path) === undefined && !uniqueMissing.has(s.storage_path)) {
      uniqueMissing.add(s.storage_path);
      missingPaths.push(s.storage_path);
    }
  }

  if (missingPaths.length > 0) {
    const { data: signedList } = await supabase.storage
      .from('trade-screenshots')
      .createSignedUrls(missingPaths, 3600);
    if (Array.isArray(signedList)) {
      for (const item of signedList) {
        if (item?.path && item?.signedUrl) {
          signedUrlCache.set(item.path, item.signedUrl, SIGNED_URL_TTL_MS);
        }
      }
    }
  }

  return rawScreenshots.map((s) => ({
    ...s,
    url: signedUrlCache.get(s.storage_path) || null,
  }));
}

async function hydrateSupabaseTradeRow(supabase, row, includeScreenshots = true) {
  const rawShots = row.trade_screenshots || [];
  const screenshots = includeScreenshots
    ? await resolveSignedScreenshotUrls(supabase, rawShots)
    : rawShots;
  return {
    ...row,
    executions: row.trade_executions || [],
    confluences: (row.trade_confluences || []).map((c) => c.label),
    psychology_tags: (row.psychology_tags || []).map((p) => p.tag),
    screenshots,
  };
}

export async function getBootstrap(req) {
  const [settings, accounts, instruments] = await Promise.all([
    getUserSettings(req),
    listAccounts(req),
    listInstruments(req),
  ]);
  return {
    user: req.user,
    mode: config.storageMode,
    settings,
    accounts,
    instruments,
  };
}

export async function getUserSettings(req) {
  const key = userKey(req.user.id, 'settings');
  const cached = dataCache.get(key);
  if (cached !== undefined) return cached;

  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', req.user.id)
      .single();
    if (error && error.code !== 'PGRST116') throw new AppError(error.message, 400);
    const result = data || {
      user_id: req.user.id,
      account_currency: 'USD',
      starting_balance: 10000,
      default_risk_percent: 1,
      default_instrument: 'XAUUSD',
      default_commission: 0,
      timezone: 'UTC',
      date_format: 'yyyy-MM-dd',
      theme: 'obsidian',
    };
    return dataCache.set(key, result, META_TTL_MS);
  }
  const db = readLocalDb();
  ensureUserDefaults(db, req.user);
  writeLocalDb(db);
  return dataCache.set(key, db.user_settings.find((s) => s.user_id === req.user.id), META_TTL_MS);
}

export async function updateUserSettings(req, updates) {
  const now = new Date().toISOString();
  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from('user_settings')
      .upsert({ user_id: req.user.id, ...updates, updated_at: now }, { onConflict: 'user_id' })
      .select('*')
      .single();
    if (error) throw new AppError(error.message, 400);
    invalidateUserData(req.user.id);
    return data;
  }
  const db = readLocalDb();
  ensureUserDefaults(db, req.user);
  const idx = db.user_settings.findIndex((s) => s.user_id === req.user.id);
  db.user_settings[idx] = { ...db.user_settings[idx], ...updates, updated_at: now };
  writeLocalDb(db);
  invalidateUserData(req.user.id);
  return db.user_settings[idx];
}

export async function listAccounts(req) {
  const key = userKey(req.user.id, 'accounts');
  const cached = dataCache.get(key);
  if (cached !== undefined) return cached;

  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from('trading_accounts')
      .select('*')
      .eq('user_id', req.user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true });
    if (error) throw new AppError(error.message, 400);
    return dataCache.set(key, data || [], META_TTL_MS);
  }
  const db = readLocalDb();
  ensureUserDefaults(db, req.user);
  writeLocalDb(db);
  return dataCache.set(key, db.trading_accounts.filter((a) => a.user_id === req.user.id), META_TTL_MS);
}

export async function createAccount(req, payload) {
  const now = new Date().toISOString();
  if (config.storageMode === 'supabase') {
    if (payload.is_default) {
      await req.supabase.from('trading_accounts').update({ is_default: false }).eq('user_id', req.user.id);
    }
    const { data, error } = await req.supabase
      .from('trading_accounts')
      .insert({ user_id: req.user.id, ...payload })
      .select('*')
      .single();
    if (error) throw new AppError(error.message, 400);
    dataCache.delete(userKey(req.user.id, 'accounts'));
    return data;
  }
  const db = readLocalDb();
  if (payload.is_default) {
    db.trading_accounts.forEach((a) => {
      if (a.user_id === req.user.id) a.is_default = false;
    });
  }
  const record = { id: uid(), user_id: req.user.id, is_archived: false, ...payload, created_at: now, updated_at: now };
  db.trading_accounts.push(record);
  writeLocalDb(db);
  dataCache.delete(userKey(req.user.id, 'accounts'));
  return record;
}

export async function updateAccount(req, id, payload) {
  const now = new Date().toISOString();
  if (config.storageMode === 'supabase') {
    if (payload.is_default) {
      await req.supabase.from('trading_accounts').update({ is_default: false }).eq('user_id', req.user.id);
    }
    const { data, error } = await req.supabase
      .from('trading_accounts')
      .update({ ...payload, updated_at: now })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select('*')
      .single();
    if (error) throw new AppError(error.message, 404);
    dataCache.delete(userKey(req.user.id, 'accounts'));
    return data;
  }
  const db = readLocalDb();
  const idx = db.trading_accounts.findIndex((a) => a.id === id && a.user_id === req.user.id);
  if (idx === -1) throw new AppError('Trading account not found', 404);
  if (payload.is_default) {
    db.trading_accounts.forEach((a) => {
      if (a.user_id === req.user.id) a.is_default = false;
    });
  }
  db.trading_accounts[idx] = { ...db.trading_accounts[idx], ...payload, updated_at: now };
  writeLocalDb(db);
  dataCache.delete(userKey(req.user.id, 'accounts'));
  return db.trading_accounts[idx];
}

export async function deleteAccount(req, id) {
  if (config.storageMode === 'supabase') {
    const { error } = await req.supabase
      .from('trading_accounts')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id);
    if (error) throw new AppError(error.message, 400);
    dataCache.delete(userKey(req.user.id, 'accounts'));
    return { deleted: true };
  }
  const db = readLocalDb();
  const before = db.trading_accounts.length;
  db.trading_accounts = db.trading_accounts.filter((a) => !(a.id === id && a.user_id === req.user.id));
  if (db.trading_accounts.length === before) throw new AppError('Trading account not found', 404);
  writeLocalDb(db);
  dataCache.delete(userKey(req.user.id, 'accounts'));
  return { deleted: true };
}

export async function listInstruments(req) {
  const key = userKey(req.user.id, 'instruments');
  const cached = dataCache.get(key);
  if (cached !== undefined) return cached;

  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from('instruments')
      .select('*')
      .eq('user_id', req.user.id)
      .order('symbol', { ascending: true });
    if (error) throw new AppError(error.message, 400);
    const result = data?.length
      ? data
      : DEFAULT_INSTRUMENTS.map((d) => ({ ...d, id: d.symbol, is_system_default: true }));
    return dataCache.set(key, result, META_TTL_MS);
  }
  const db = readLocalDb();
  ensureUserDefaults(db, req.user);
  writeLocalDb(db);
  const result = db.instruments
    .filter((i) => i.user_id === req.user.id)
    .sort((a, b) => a.symbol.localeCompare(b.symbol));
  return dataCache.set(key, result, META_TTL_MS);
}

export async function upsertInstrument(req, payload, id = null) {
  const now = new Date().toISOString();
  if (config.storageMode === 'supabase') {
    if (id) {
      const { data, error } = await req.supabase
        .from('instruments')
        .update({ ...payload, updated_at: now })
        .eq('id', id)
        .eq('user_id', req.user.id)
        .select('*')
        .single();
      if (error) throw new AppError(error.message, 400);
      invalidateUserData(req.user.id);
      return data;
    }
    const { data, error } = await req.supabase
      .from('instruments')
      .upsert({ user_id: req.user.id, ...payload }, { onConflict: 'user_id,symbol' })
      .select('*')
      .single();
    if (error) throw new AppError(error.message, 400);
    invalidateUserData(req.user.id);
    return data;
  }
  const db = readLocalDb();
  ensureUserDefaults(db, req.user);
  if (id) {
    const idx = db.instruments.findIndex((i) => i.id === id && i.user_id === req.user.id);
    if (idx === -1) throw new AppError('Instrument not found', 404);
    db.instruments[idx] = { ...db.instruments[idx], ...payload, updated_at: now };
    writeLocalDb(db);
    invalidateUserData(req.user.id);
    return db.instruments[idx];
  }
  const existingIdx = db.instruments.findIndex(
    (i) => i.user_id === req.user.id && i.symbol.toUpperCase() === payload.symbol.toUpperCase()
  );
  if (existingIdx !== -1) {
    db.instruments[existingIdx] = { ...db.instruments[existingIdx], ...payload, updated_at: now };
    writeLocalDb(db);
    invalidateUserData(req.user.id);
    return db.instruments[existingIdx];
  }
  const record = { id: uid(), user_id: req.user.id, ...payload, created_at: now, updated_at: now };
  db.instruments.push(record);
  writeLocalDb(db);
  invalidateUserData(req.user.id);
  return record;
}

export async function deleteInstrument(req, id) {
  if (config.storageMode === 'supabase') {
    const { error } = await req.supabase.from('instruments').delete().eq('id', id).eq('user_id', req.user.id);
    if (error) throw new AppError(error.message, 400);
    invalidateUserData(req.user.id);
    return { deleted: true };
  }
  const db = readLocalDb();
  const before = db.instruments.length;
  db.instruments = db.instruments.filter((i) => !(i.id === id && i.user_id === req.user.id));
  if (db.instruments.length === before) throw new AppError('Instrument not found', 404);
  writeLocalDb(db);
  invalidateUserData(req.user.id);
  return { deleted: true };
}

function attachLocalRelations(db, trade, accessToken) {
  const executions = db.trade_executions
    .filter((e) => e.trade_id === trade.id && e.user_id === trade.user_id)
    .sort((a, b) => String(a.exit_time || a.created_at).localeCompare(String(b.exit_time || b.created_at)));
  const confluences = db.trade_confluences
    .filter((c) => c.trade_id === trade.id && c.user_id === trade.user_id)
    .map((c) => c.label);
  const psychology_tags = db.psychology_tags
    .filter((p) => p.trade_id === trade.id && p.user_id === trade.user_id)
    .map((p) => p.tag);
  const screenshots = db.trade_screenshots
    .filter((s) => s.trade_id === trade.id && s.user_id === trade.user_id)
    .map((s) => ({
      ...s,
      url: `/api/trades/${trade.id}/screenshots/${s.id}/file?token=${encodeURIComponent(accessToken || '')}`,
    }));
  return { ...trade, executions, confluences, psychology_tags, screenshots };
}

function normalizeTradeFiltersKey(filters, includeScreenshots) {
  return JSON.stringify({
    from: filters.from || '',
    to: filters.to || '',
    instrument: filters.instrument || '',
    session: filters.session || '',
    setup: filters.setup || '',
    status: filters.status || '',
    result: filters.result || '',
    direction: filters.direction || '',
    account_id: filters.account_id || '',
    search: filters.search || '',
    sortBy: filters.sortBy || 'trade_date',
    sortDir: filters.sortDir || 'desc',
    shots: includeScreenshots ? 1 : 0,
  });
}

export async function listRawTrades(req, filters = {}, options = {}) {
  const includeScreenshots = options.includeScreenshots !== false;
  const cacheKey = userKey(req.user.id, `trades:${normalizeTradeFiltersKey(filters, includeScreenshots)}`);
  const cached = dataCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let hydrated = [];
  let instruments = [];

  if (config.storageMode === 'supabase') {
    const selectCols = includeScreenshots
      ? `*, trade_executions(*), trade_confluences(label), psychology_tags(tag), trade_screenshots(*)`
      : `*, trade_executions(*), trade_confluences(label), psychology_tags(tag)`;

    // Push equality and range filters directly into PostgreSQL!
    let query = req.supabase
      .from('trades')
      .select(selectCols)
      .eq('user_id', req.user.id);

    if (filters.from) query = query.gte('trade_date', String(filters.from));
    if (filters.to) query = query.lte('trade_date', String(filters.to));
    if (filters.instrument && filters.instrument !== 'all') {
      query = query.eq('instrument', String(filters.instrument).toUpperCase());
    }
    if (filters.session && filters.session !== 'all') {
      query = query.eq('session', String(filters.session));
    }
    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', String(filters.status));
    }
    if (filters.direction && filters.direction !== 'all') {
      query = query.eq('direction', String(filters.direction));
    }
    if (filters.account_id && filters.account_id !== 'all') {
      query = query.eq('account_id', String(filters.account_id));
    }

    query = query
      .order('trade_date', { ascending: false })
      .order('created_at', { ascending: false });

    // Run instruments & trades query IN PARALLEL
    const [instList, tradesRes] = await Promise.all([listInstruments(req), query]);
    instruments = instList;
    if (tradesRes.error) throw new AppError(tradesRes.error.message, 400);
    const rows = tradesRes.data || [];

    // Sign ALL screenshot paths in ONE single batched request instead of N×M requests!
    let urlMap = new Map();
    if (includeScreenshots) {
      const allShots = rows.flatMap((r) => r.trade_screenshots || []);
      const resolved = await resolveSignedScreenshotUrls(req.supabase, allShots);
      for (const s of resolved) {
        urlMap.set(s.id, s.url);
      }
    }

    hydrated = rows.map((row) => ({
      ...row,
      executions: row.trade_executions || [],
      confluences: (row.trade_confluences || []).map((c) => c.label),
      psychology_tags: (row.psychology_tags || []).map((p) => p.tag),
      screenshots: includeScreenshots
        ? (row.trade_screenshots || []).map((s) => ({ ...s, url: urlMap.get(s.id) || null }))
        : [],
    }));
  } else {
    instruments = await listInstruments(req);
    const db = readLocalDb();
    hydrated = db.trades
      .filter((t) => t.user_id === req.user.id)
      .map((t) => attachLocalRelations(db, t, req.accessToken));
  }

  const instrumentsMap = buildInstrumentsMap(instruments);
  let enriched = hydrated.map((t) => enrichTrade(t, instrumentsMap));

  // Apply remaining filters (needed for local mode + computed fields like `result`)
  if (filters.from) {
    enriched = enriched.filter((t) => String(t.trade_date) >= String(filters.from));
  }
  if (filters.to) {
    enriched = enriched.filter((t) => String(t.trade_date) <= String(filters.to));
  }
  if (filters.instrument && filters.instrument !== 'all') {
    enriched = enriched.filter((t) => t.instrument.toUpperCase() === filters.instrument.toUpperCase());
  }
  if (filters.session && filters.session !== 'all') {
    enriched = enriched.filter((t) => t.session === filters.session);
  }
  if (filters.setup && filters.setup !== 'all') {
    enriched = enriched.filter((t) => (t.entry_model || 'Unspecified') === filters.setup);
  }
  if (filters.status && filters.status !== 'all') {
    enriched = enriched.filter((t) => t.status === filters.status);
  }
  if (filters.result && filters.result !== 'all') {
    enriched = enriched.filter((t) => t.computed.result === filters.result);
  }
  if (filters.direction && filters.direction !== 'all') {
    enriched = enriched.filter((t) => t.direction === filters.direction);
  }
  if (filters.account_id && filters.account_id !== 'all') {
    enriched = enriched.filter((t) => t.account_id === filters.account_id);
  }
  if (filters.search) {
    const q = String(filters.search).toLowerCase().trim();
    enriched = enriched.filter((t) =>
      [
        t.trade_ref,
        t.instrument,
        t.session,
        t.entry_model,
        t.market_structure,
        t.reason_for_entry,
        t.emotional_state,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }

  // Sort
  const sortBy = filters.sortBy || 'trade_date';
  const sortDir = filters.sortDir === 'asc' ? 1 : -1;
  enriched.sort((a, b) => {
    const getVal = (item) => {
      switch (sortBy) {
        case 'net_pnl': return item.computed.net_pnl ?? -Infinity;
        case 'actual_r': return item.computed.actual_r ?? -Infinity;
        case 'planned_rr': return item.computed.planned_rr ?? -Infinity;
        case 'lot_size': return Number(item.lot_size ?? 0);
        case 'instrument': return item.instrument || '';
        case 'trade_ref': return item.trade_ref || '';
        case 'result': return item.computed.result || '';
        case 'trade_date':
        default:
          return `${item.trade_date || ''}T${item.entry_time || item.created_at || ''}`;
      }
    };
    const va = getVal(a);
    const vb = getVal(b);
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * sortDir;
    return String(va).localeCompare(String(vb)) * sortDir;
  });

  return dataCache.set(cacheKey, enriched, ANALYTICS_TTL_MS);
}

/**
 * Fetch a SINGLE trade directly by ID (no full-table scan!).
 */
export async function getTradeById(req, id) {
  if (config.storageMode === 'supabase') {
    const [instruments, tradeRes] = await Promise.all([
      listInstruments(req),
      req.supabase
        .from('trades')
        .select(`*, trade_executions(*), trade_confluences(label), psychology_tags(tag), trade_screenshots(*)`)
        .eq('id', id)
        .eq('user_id', req.user.id)
        .single(),
    ]);
    if (tradeRes.error || !tradeRes.data) {
      throw new AppError('Trade not found', 404);
    }
    const hydrated = await hydrateSupabaseTradeRow(req.supabase, tradeRes.data, true);
    return enrichTrade(hydrated, buildInstrumentsMap(instruments));
  }

  const instruments = await listInstruments(req);
  const db = readLocalDb();
  const row = db.trades.find((t) => t.id === id && t.user_id === req.user.id);
  if (!row) throw new AppError('Trade not found', 404);
  return enrichTrade(attachLocalRelations(db, row, req.accessToken), buildInstrumentsMap(instruments));
}

async function verifyTradeOwnership(req, tradeId) {
  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from('trades')
      .select('id')
      .eq('id', tradeId)
      .eq('user_id', req.user.id)
      .single();
    if (error || !data) throw new AppError('Trade not found', 404);
    return;
  }
  const db = readLocalDb();
  if (!db.trades.some((t) => t.id === tradeId && t.user_id === req.user.id)) {
    throw new AppError('Trade not found', 404);
  }
}

export async function createTrade(req, payload, options = {}) {
  const { executions = [], confluences = [], psychology_tags = [], ...tradeFields } = payload;
  const now = new Date().toISOString();
  const skipHydrate = Boolean(options.skipHydrate);

  if (config.storageMode === 'supabase') {
    const { data: tradeId, error } = await req.supabase.rpc('upsert_trade_bundle', {
      p_trade: { ...tradeFields, is_demo: Boolean(payload.is_demo) },
      p_executions: executions,
      p_confluences: confluences,
      p_psychology_tags: psychology_tags,
    });
    if (error) throw new AppError(error.message, 400);
    if (payload.is_demo) {
      await req.supabase
        .from('trades')
        .update({ is_demo: true })
        .eq('id', tradeId)
        .eq('user_id', req.user.id);
    }
    invalidateUserTrades(req.user.id);
    if (skipHydrate) return { id: tradeId };
    return getTradeById(req, tradeId);
  }

  const db = readLocalDb();
  ensureUserDefaults(db, req.user);
  const defaultAccount = db.trading_accounts.find((a) => a.user_id === req.user.id && a.is_default)
    || db.trading_accounts.find((a) => a.user_id === req.user.id);
  const tradeId = uid();
  const tradeRef = nextLocalTradeRef(db, req.user.id);

  const tradeRecord = {
    id: tradeId,
    user_id: req.user.id,
    trade_ref: tradeRef,
    ...tradeFields,
    account_id: tradeFields.account_id || defaultAccount?.id || null,
    is_demo: Boolean(payload.is_demo),
    created_at: now,
    updated_at: now,
  };
  db.trades.push(tradeRecord);

  for (const ex of executions) {
    db.trade_executions.push({
      id: uid(),
      user_id: req.user.id,
      trade_id: tradeId,
      ...ex,
      created_at: now,
      updated_at: now,
    });
  }
  for (const label of new Set(confluences)) {
    db.trade_confluences.push({ id: uid(), user_id: req.user.id, trade_id: tradeId, label, created_at: now });
  }
  for (const tag of new Set(psychology_tags)) {
    db.psychology_tags.push({ id: uid(), user_id: req.user.id, trade_id: tradeId, tag, severity: 1, created_at: now });
  }

  writeLocalDb(db);
  invalidateUserTrades(req.user.id);
  if (skipHydrate) return { id: tradeId };
  return getTradeById(req, tradeId);
}

export async function updateTrade(req, id, payload) {
  const { executions = [], confluences = [], psychology_tags = [], ...tradeFields } = payload;
  const now = new Date().toISOString();

  if (config.storageMode === 'supabase') {
    const { data: tradeId, error } = await req.supabase.rpc('upsert_trade_bundle', {
      p_trade: { id, ...tradeFields },
      p_executions: executions,
      p_confluences: confluences,
      p_psychology_tags: psychology_tags,
    });
    if (error) throw new AppError(error.message, 400);
    invalidateUserTrades(req.user.id);
    return getTradeById(req, tradeId);
  }

  const db = readLocalDb();
  const idx = db.trades.findIndex((t) => t.id === id && t.user_id === req.user.id);
  if (idx === -1) throw new AppError('Trade not found', 404);

  db.trades[idx] = {
    ...db.trades[idx],
    ...tradeFields,
    id: db.trades[idx].id,
    user_id: db.trades[idx].user_id,
    trade_ref: db.trades[idx].trade_ref,
    updated_at: now,
  };

  db.trade_executions = db.trade_executions.filter((e) => !(e.trade_id === id && e.user_id === req.user.id));
  db.trade_confluences = db.trade_confluences.filter((c) => !(c.trade_id === id && c.user_id === req.user.id));
  db.psychology_tags = db.psychology_tags.filter((p) => !(p.trade_id === id && p.user_id === req.user.id));

  for (const ex of executions) {
    db.trade_executions.push({
      id: ex.id || uid(),
      user_id: req.user.id,
      trade_id: id,
      ...ex,
      created_at: now,
      updated_at: now,
    });
  }
  for (const label of new Set(confluences)) {
    db.trade_confluences.push({ id: uid(), user_id: req.user.id, trade_id: id, label, created_at: now });
  }
  for (const tag of new Set(psychology_tags)) {
    db.psychology_tags.push({ id: uid(), user_id: req.user.id, trade_id: id, tag, severity: 1, created_at: now });
  }

  writeLocalDb(db);
  invalidateUserTrades(req.user.id);
  return getTradeById(req, id);
}

export async function deleteTrade(req, id) {
  if (config.storageMode === 'supabase') {
    const { data: shots } = await req.supabase
      .from('trade_screenshots')
      .select('storage_path')
      .eq('trade_id', id)
      .eq('user_id', req.user.id);
    if (shots?.length) {
      const paths = shots.map((s) => s.storage_path);
      paths.forEach((p) => signedUrlCache.delete(p));
      await req.supabase.storage.from('trade-screenshots').remove(paths);
    }
    const { error } = await req.supabase.from('trades').delete().eq('id', id).eq('user_id', req.user.id);
    if (error) throw new AppError(error.message, 400);
    invalidateUserTrades(req.user.id);
    return { deleted: true };
  }

  const db = readLocalDb();
  const existing = db.trades.find((t) => t.id === id && t.user_id === req.user.id);
  if (!existing) throw new AppError('Trade not found', 404);

  const shots = db.trade_screenshots.filter((s) => s.trade_id === id && s.user_id === req.user.id);
  for (const s of shots) {
    const filePath = path.join(config.localUploadsDir, s.storage_path);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  db.trades = db.trades.filter((t) => !(t.id === id && t.user_id === req.user.id));
  db.trade_executions = db.trade_executions.filter((e) => e.trade_id !== id);
  db.trade_confluences = db.trade_confluences.filter((c) => c.trade_id !== id);
  db.psychology_tags = db.psychology_tags.filter((p) => p.trade_id !== id);
  db.trade_screenshots = db.trade_screenshots.filter((s) => s.trade_id !== id);
  writeLocalDb(db);
  invalidateUserTrades(req.user.id);
  return { deleted: true };
}

export async function saveScreenshot(req, tradeId, file, category = 'entry', caption = null, replaceId = null) {
  // Lightweight ownership check instead of loading all trades!
  await verifyTradeOwnership(req, tradeId);
  const ext = path.extname(file.originalname || '.png').toLowerCase() || '.png';
  const safeName = `${uid()}${ext}`;
  const storagePath = `${req.user.id}/${tradeId}/${safeName}`;
  const now = new Date().toISOString();

  if (config.storageMode === 'supabase') {
    const { error: upErr } = await req.supabase.storage
      .from('trade-screenshots')
      .upload(storagePath, file.buffer, { contentType: file.mimetype, upsert: false });
    if (upErr) throw new AppError(upErr.message, 400);

    if (replaceId) {
      const { data: old } = await req.supabase
        .from('trade_screenshots')
        .select('storage_path')
        .eq('id', replaceId)
        .eq('user_id', req.user.id)
        .single();
      if (old?.storage_path) {
        signedUrlCache.delete(old.storage_path);
        await req.supabase.storage.from('trade-screenshots').remove([old.storage_path]);
      }
      const { data, error } = await req.supabase
        .from('trade_screenshots')
        .update({
          category,
          storage_path: storagePath,
          original_filename: file.originalname,
          mime_type: file.mimetype,
          file_size: file.size,
          caption,
          updated_at: now,
        })
        .eq('id', replaceId)
        .eq('user_id', req.user.id)
        .select('*')
        .single();
      if (error) throw new AppError(error.message, 400);
      const { data: signed } = await req.supabase.storage.from('trade-screenshots').createSignedUrl(storagePath, 3600);
      if (signed?.signedUrl) signedUrlCache.set(storagePath, signed.signedUrl, SIGNED_URL_TTL_MS);
      invalidateUserTrades(req.user.id);
      return { ...data, url: signed?.signedUrl || null };
    }

    const { data, error } = await req.supabase
      .from('trade_screenshots')
      .insert({
        user_id: req.user.id,
        trade_id: tradeId,
        category,
        storage_path: storagePath,
        original_filename: file.originalname,
        mime_type: file.mimetype,
        file_size: file.size,
        caption,
      })
      .select('*')
      .single();
    if (error) throw new AppError(error.message, 400);
    const { data: signed } = await req.supabase.storage.from('trade-screenshots').createSignedUrl(storagePath, 3600);
    if (signed?.signedUrl) signedUrlCache.set(storagePath, signed.signedUrl, SIGNED_URL_TTL_MS);
    invalidateUserTrades(req.user.id);
    return { ...data, url: signed?.signedUrl || null };
  }

  // Local mode
  const fullPath = path.join(config.localUploadsDir, storagePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, file.buffer);

  const db = readLocalDb();
  let record;
  if (replaceId) {
    const idx = db.trade_screenshots.findIndex(
      (s) => s.id === replaceId && s.trade_id === tradeId && s.user_id === req.user.id
    );
    if (idx === -1) throw new AppError('Screenshot not found', 404);
    const oldPath = path.join(config.localUploadsDir, db.trade_screenshots[idx].storage_path);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    db.trade_screenshots[idx] = {
      ...db.trade_screenshots[idx],
      category,
      storage_path: storagePath,
      original_filename: file.originalname,
      mime_type: file.mimetype,
      file_size: file.size,
      caption,
      updated_at: now,
    };
    record = db.trade_screenshots[idx];
  } else {
    record = {
      id: uid(),
      user_id: req.user.id,
      trade_id: tradeId,
      category,
      storage_path: storagePath,
      original_filename: file.originalname,
      mime_type: file.mimetype,
      file_size: file.size,
      caption,
      created_at: now,
      updated_at: now,
    };
    db.trade_screenshots.push(record);
  }
  writeLocalDb(db);
  invalidateUserTrades(req.user.id);
  return {
    ...record,
    url: `/api/trades/${tradeId}/screenshots/${record.id}/file?token=${encodeURIComponent(req.accessToken)}`,
  };
}

export async function deleteScreenshot(req, tradeId, screenshotId) {
  if (config.storageMode === 'supabase') {
    const { data: old } = await req.supabase
      .from('trade_screenshots')
      .select('storage_path')
      .eq('id', screenshotId)
      .eq('trade_id', tradeId)
      .eq('user_id', req.user.id)
      .single();
    if (!old) throw new AppError('Screenshot not found', 404);
    signedUrlCache.delete(old.storage_path);
    await req.supabase.storage.from('trade-screenshots').remove([old.storage_path]);
    await req.supabase.from('trade_screenshots').delete().eq('id', screenshotId).eq('user_id', req.user.id);
    invalidateUserTrades(req.user.id);
    return { deleted: true };
  }
  const db = readLocalDb();
  const target = db.trade_screenshots.find(
    (s) => s.id === screenshotId && s.trade_id === tradeId && s.user_id === req.user.id
  );
  if (!target) throw new AppError('Screenshot not found', 404);
  const fullPath = path.join(config.localUploadsDir, target.storage_path);
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  db.trade_screenshots = db.trade_screenshots.filter((s) => s.id !== screenshotId);
  writeLocalDb(db);
  invalidateUserTrades(req.user.id);
  return { deleted: true };
}

export function getLocalScreenshotFile(req, tradeId, screenshotId) {
  const db = readLocalDb();
  const target = db.trade_screenshots.find(
    (s) => s.id === screenshotId && s.trade_id === tradeId && s.user_id === req.user.id
  );
  if (!target) throw new AppError('Screenshot not found', 404);
  const fullPath = path.join(config.localUploadsDir, target.storage_path);
  if (!fs.existsSync(fullPath)) throw new AppError('Screenshot file missing on disk', 404);
  return { fullPath, mimeType: target.mime_type || 'image/png' };
}

export async function getAnalytics(req, filters = {}) {
  const cacheKey = userKey(req.user.id, `analytics:${JSON.stringify(filters)}`);
  const cached = dataCache.get(cacheKey);
  if (cached !== undefined) return cached;

  // Fetch settings and trades (WITHOUT signing screenshot URLs!) IN PARALLEL
  const [settings, trades] = await Promise.all([
    getUserSettings(req),
    listRawTrades(req, filters, { includeScreenshots: false }),
  ]);

  const startingBalance = settings?.starting_balance ?? 10000;
  const summary = calculatePortfolioStats(trades, startingBalance);

  const byInstrument = breakdownBy(trades, (t) => t.instrument).sort((a, b) => b.net_pnl - a.net_pnl);
  const bySession = breakdownBy(trades, (t) => t.session).sort((a, b) => b.net_pnl - a.net_pnl);
  const bySetup = breakdownBy(trades, (t) => t.entry_model || 'Unspecified').sort((a, b) => b.net_pnl - a.net_pnl);
  const byWeekday = breakdownBy(trades, (t) => t.computed.day_of_week || 'Unspecified');
  const weekdayOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  byWeekday.sort((a, b) => weekdayOrder.indexOf(a.key) - weekdayOrder.indexOf(b.key));
  const byMonth = breakdownBy(trades, (t) => String(t.trade_date || '').slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key));
  const byTimeframe = breakdownBy(trades, (t) => t.entry_timeframe || 'Unspecified').sort((a, b) => b.trades - a.trades);
  const byDirection = breakdownBy(trades, (t) => (t.direction === 'buy' ? 'Long' : 'Short'));
  const byBias = breakdownBy(trades, (t) => t.htf_bias || 'Unspecified');
  const byRiskBucket = breakdownBy(trades, (t) => {
    const rp = t.computed.risk_percent;
    if (rp === null || rp === undefined) return 'Unknown';
    if (rp <= 0.5) return '≤ 0.5%';
    if (rp <= 1.0) return '0.5% – 1.0%';
    if (rp <= 1.5) return '1.0% – 1.5%';
    if (rp <= 2.0) return '1.5% – 2.0%';
    return '> 2.0%';
  });

  const psychology = analyzePsychology(trades, 3);
  const hasDemoTrades = trades.some((t) => t.is_demo);

  const result = {
    summary,
    breakdowns: {
      instrument: byInstrument,
      session: bySession,
      setup: bySetup,
      weekday: byWeekday,
      month: byMonth,
      timeframe: byTimeframe,
      direction: byDirection,
      bias: byBias,
      risk: byRiskBucket,
      psychology: psychology.frequencies,
    },
    psychology,
    recent_trades: trades.slice(0, 5),
    has_demo_trades: hasDemoTrades,
  };

  return dataCache.set(cacheKey, result, ANALYTICS_TTL_MS);
}

export function buildPeriodReviewSummary(trades, startingBalance = 10000) {
  const stats = calculatePortfolioStats(trades, startingBalance);
  const bySetup = breakdownBy(trades, (t) => t.entry_model || 'Unspecified')
    .sort((a, b) => b.net_pnl - a.net_pnl);
  const psych = analyzePsychology(trades, 2);

  return {
    trades: stats.closed_trades,
    open_trades: stats.open_trades,
    wins: stats.wins,
    losses: stats.losses,
    breakevens: stats.breakevens,
    net_pnl: stats.net_pnl,
    win_rate: stats.win_rate,
    profit_factor: stats.profit_factor === Infinity ? '∞' : stats.profit_factor,
    avg_r: stats.avg_r,
    best_trade: stats.largest_win,
    worst_trade: stats.largest_loss,
    top_setup: bySetup[0] || null,
    most_common_mistake: psych.most_common_mistake,
    plan_adherence_pct: psych.plan_adherence_pct,
  };
}

export async function listReviews(req, kind = 'weekly') {
  const table = kind === 'monthly' ? 'monthly_reviews' : 'weekly_reviews';
  const orderCol = kind === 'monthly' ? 'month_key' : 'week_start';
  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from(table)
      .select('*')
      .eq('user_id', req.user.id)
      .order(orderCol, { ascending: false });
    if (error) throw new AppError(error.message, 400);
    return data || [];
  }
  const db = readLocalDb();
  return (db[table] || [])
    .filter((r) => r.user_id === req.user.id)
    .sort((a, b) => String(b[orderCol]).localeCompare(String(a[orderCol])));
}

export async function upsertWeeklyReview(req, weekStart, weekEnd, isoWeek, reflection) {
  const [settings, trades] = await Promise.all([
    getUserSettings(req),
    listRawTrades(req, { from: weekStart, to: weekEnd }, { includeScreenshots: false }),
  ]);
  const statsSnapshot = buildPeriodReviewSummary(trades, settings?.starting_balance ?? 10000);
  const now = new Date().toISOString();

  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from('weekly_reviews')
      .upsert({
        user_id: req.user.id,
        week_start: weekStart,
        week_end: weekEnd,
        iso_week: isoWeek,
        stats_snapshot: statsSnapshot,
        ...reflection,
        updated_at: now,
      }, { onConflict: 'user_id,week_start' })
      .select('*')
      .single();
    if (error) throw new AppError(error.message, 400);
    return data;
  }

  const db = readLocalDb();
  const idx = db.weekly_reviews.findIndex((r) => r.user_id === req.user.id && r.week_start === weekStart);
  if (idx !== -1) {
    db.weekly_reviews[idx] = {
      ...db.weekly_reviews[idx],
      week_end: weekEnd,
      iso_week: isoWeek,
      stats_snapshot: statsSnapshot,
      ...reflection,
      updated_at: now,
    };
    writeLocalDb(db);
    return db.weekly_reviews[idx];
  }
  const record = {
    id: uid(),
    user_id: req.user.id,
    week_start: weekStart,
    week_end: weekEnd,
    iso_week: isoWeek,
    stats_snapshot: statsSnapshot,
    ...reflection,
    created_at: now,
    updated_at: now,
  };
  db.weekly_reviews.push(record);
  writeLocalDb(db);
  return record;
}

export async function upsertMonthlyReview(req, monthKey, reflection) {
  const [y, m] = monthKey.split('-').map(Number);
  const from = `${monthKey}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const to = `${monthKey}-${String(lastDay).padStart(2, '0')}`;
  const [settings, trades] = await Promise.all([
    getUserSettings(req),
    listRawTrades(req, { from, to }, { includeScreenshots: false }),
  ]);
  const statsSnapshot = buildPeriodReviewSummary(trades, settings?.starting_balance ?? 10000);
  const now = new Date().toISOString();

  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from('monthly_reviews')
      .upsert({
        user_id: req.user.id,
        month_key: monthKey,
        stats_snapshot: statsSnapshot,
        ...reflection,
        updated_at: now,
      }, { onConflict: 'user_id,month_key' })
      .select('*')
      .single();
    if (error) throw new AppError(error.message, 400);
    return data;
  }

  const db = readLocalDb();
  const idx = db.monthly_reviews.findIndex((r) => r.user_id === req.user.id && r.month_key === monthKey);
  if (idx !== -1) {
    db.monthly_reviews[idx] = {
      ...db.monthly_reviews[idx],
      stats_snapshot: statsSnapshot,
      ...reflection,
      updated_at: now,
    };
    writeLocalDb(db);
    return db.monthly_reviews[idx];
  }
  const record = {
    id: uid(),
    user_id: req.user.id,
    month_key: monthKey,
    stats_snapshot: statsSnapshot,
    ...reflection,
    created_at: now,
    updated_at: now,
  };
  db.monthly_reviews.push(record);
  writeLocalDb(db);
  return record;
}

export async function hasDemoTrades(req) {
  if (config.storageMode === 'supabase') {
    const { data, error } = await req.supabase
      .from('trades')
      .select('id')
      .eq('user_id', req.user.id)
      .eq('is_demo', true)
      .limit(1);
    if (error) throw new AppError(error.message, 400);
    return Boolean(data?.length);
  }
  const db = readLocalDb();
  return db.trades.some((t) => t.user_id === req.user.id && t.is_demo);
}

export async function clearDemoTrades(req) {
  if (config.storageMode === 'supabase') {
    const { error } = await req.supabase
      .from('trades')
      .delete()
      .eq('user_id', req.user.id)
      .eq('is_demo', true);
    if (error) throw new AppError(error.message, 400);
    invalidateUserTrades(req.user.id);
    return { cleared: true };
  }
  const db = readLocalDb();
  const demoIds = new Set(db.trades.filter((t) => t.user_id === req.user.id && t.is_demo).map((t) => t.id));
  db.trades = db.trades.filter((t) => !demoIds.has(t.id));
  db.trade_executions = db.trade_executions.filter((e) => !demoIds.has(e.trade_id));
  db.trade_confluences = db.trade_confluences.filter((c) => !demoIds.has(c.trade_id));
  db.psychology_tags = db.psychology_tags.filter((p) => !demoIds.has(p.trade_id));
  db.trade_screenshots = db.trade_screenshots.filter((s) => !demoIds.has(s.trade_id));
  writeLocalDb(db);
  invalidateUserTrades(req.user.id);
  return { cleared: true, removed_count: demoIds.size };
}
