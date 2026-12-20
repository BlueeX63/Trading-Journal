import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = (process.env.NODE_ENV || 'development').toLowerCase();
const isProduction = nodeEnv === 'production';

const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
const requestedMode = (process.env.STORAGE_MODE || 'auto').toLowerCase();

const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);
const resolvedMode =
  requestedMode === 'supabase'
    ? 'supabase'
    : requestedMode === 'local'
      ? 'local'
      : hasSupabaseConfig
        ? 'supabase'
        : 'local';

function parseOrigins(raw) {
  const list = String(raw || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (!isProduction) {
    for (const devOrigin of ['http://localhost:5173', 'http://127.0.0.1:5173']) {
      if (!list.includes(devOrigin)) list.push(devOrigin);
    }
  }
  return list;
}

export const config = {
  nodeEnv,
  isProduction,
  port: Number(process.env.PORT || 4000),
  allowedOrigins: parseOrigins(process.env.FRONTEND_ORIGIN || 'http://localhost:5173'),
  storageMode: resolvedMode,
  supabaseUrl,
  supabaseAnonKey,
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  localJwtSecret: process.env.LOCAL_JWT_SECRET || 'edge-journal-dev-local-secret-key-2026',
  localDataDir: path.resolve(__dirname, '../../data'),
  localUploadsDir: path.resolve(__dirname, '../../data/uploads'),
};

if (config.storageMode === 'supabase' && !hasSupabaseConfig) {
  throw new Error('STORAGE_MODE=supabase requires SUPABASE_URL and SUPABASE_ANON_KEY');
}

if (config.isProduction && config.storageMode === 'local') {
  console.warn(
    '[EDGE JOURNAL] WARNING: Running in production with STORAGE_MODE=local. ' +
    'Cloud disk storage is ephemeral — set SUPABASE_URL and SUPABASE_ANON_KEY in Render environment variables.'
  );
}
