import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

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

export const config = {
  port: Number(process.env.PORT || 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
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
