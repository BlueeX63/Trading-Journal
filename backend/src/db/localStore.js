import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { DEFAULT_INSTRUMENTS } from '../../../shared/financeEngine.js';

const DB_FILE = path.join(config.localDataDir, 'edge_journal_db.json');

const EMPTY_DB = {
  users: [],
  profiles: [],
  user_settings: [],
  user_trade_counters: {},
  trading_accounts: [],
  instruments: [],
  trades: [],
  trade_executions: [],
  trade_screenshots: [],
  trade_confluences: [],
  psychology_tags: [],
  weekly_reviews: [],
  monthly_reviews: [],
};

function ensureDirs() {
  if (!fs.existsSync(config.localDataDir)) {
    fs.mkdirSync(config.localDataDir, { recursive: true });
  }
  if (!fs.existsSync(config.localUploadsDir)) {
    fs.mkdirSync(config.localUploadsDir, { recursive: true });
  }
}

export function readLocalDb() {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(EMPTY_DB, null, 2), 'utf8');
    return structuredClone(EMPTY_DB);
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...structuredClone(EMPTY_DB), ...parsed };
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

export function writeLocalDb(db) {
  ensureDirs();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function nextLocalTradeRef(db, userId) {
  const current = Number(db.user_trade_counters[userId] || 0);
  const next = current + 1;
  db.user_trade_counters[userId] = next;
  return `EJ-${String(next).padStart(6, '0')}`;
}

export function ensureUserDefaults(db, user) {
  const now = new Date().toISOString();
  if (!db.profiles.some((p) => p.id === user.id)) {
    db.profiles.push({
      id: user.id,
      email: user.email,
      full_name: user.full_name || user.email.split('@')[0],
      trader_handle: user.full_name || user.email.split('@')[0],
      created_at: now,
      updated_at: now,
    });
  }
  if (!db.user_settings.some((s) => s.user_id === user.id)) {
    db.user_settings.push({
      user_id: user.id,
      account_currency: 'USD',
      starting_balance: 10000,
      default_risk_percent: 1,
      default_instrument: 'XAUUSD',
      default_commission: 0,
      timezone: 'UTC',
      date_format: 'yyyy-MM-dd',
      theme: 'obsidian',
      created_at: now,
      updated_at: now,
    });
  }
  if (!db.trading_accounts.some((a) => a.user_id === user.id)) {
    db.trading_accounts.push({
      id: crypto.randomUUID(),
      user_id: user.id,
      name: 'Primary SMC Account',
      broker: 'Personal',
      account_type: 'live',
      currency: 'USD',
      starting_balance: 10000,
      leverage: '1:100',
      is_default: true,
      is_archived: false,
      created_at: now,
      updated_at: now,
    });
  }
  if (!db.instruments.some((i) => i.user_id === user.id)) {
    for (const inst of DEFAULT_INSTRUMENTS) {
      db.instruments.push({
        id: crypto.randomUUID(),
        user_id: user.id,
        ...inst,
        default_commission: 0,
        created_at: now,
        updated_at: now,
      });
    }
  }
}

export function uid() {
  return crypto.randomUUID();
}
