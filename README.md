# EDGE JOURNAL

**Trade with intention. Review with precision.**

A personal Forex & Smart Money Concepts (SMC) Trading Journal built with React, Vite, Tailwind CSS, Express.js, and Supabase PostgreSQL/Storage.

## Architecture

- `shared/financeEngine.js` — Single source of truth for financial calculations (Planned R:R, Initial Risk, Gross/Net P&L, Partial Exits, Actual R, Win Rate excluding breakeven, Profit Factor, Expected Value, Max Drawdown, Streaks, Psychology Insights).
- `shared/financeEngine.test.js` — Automated unit tests (`npm run test:finance`).
- `supabase/migrations/` — Complete PostgreSQL schema (11 tables, sequential `EJ-000001` trade ref generator, strict RLS policies, private screenshot storage bucket, and transactional `upsert_trade_bundle` RPC).
- `backend/` — Express REST API with Zod validation, centralized error handling, JWT auth verification, screenshot handling, CSV/JSON exports, and isolated demo dataset management.
- `frontend/` — React + Vite + Tailwind CSS + React Router + Recharts + TanStack Table + React Hook Form + Zod.

## Quick Start

1. **Install dependencies** (already installed in this workspace):
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

2. **Configure environment (optional — Supabase mode)**:
   Copy `backend/.env.example` to `backend/.env` and set:
   ```env
   SUPABASE_URL=your_supabase_project_url
   SUPABASE_ANON_KEY=your_supabase_anon_key
   STORAGE_MODE=auto
   ```
   Apply the SQL files in `supabase/migrations/` in order inside your Supabase SQL Editor:
   - `001_initial_schema.sql`
   - `002_rpc_and_storage.sql`

   > **Note:** When Supabase env vars are omitted, the backend automatically runs in **local authenticated persistence mode** (JSON storage under `data/` with scrypt password hashing and HMAC JWTs) so you can use and verify the entire application immediately. Never place service-role keys in frontend code.

3. **Run backend & frontend** (in two terminals):
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
   Open `http://localhost:5173`.

4. **Run tests & production build**:
   ```bash
   npm run test:finance
   npm run build:frontend
   ```

## Demo Data Policy

The application starts completely empty with zero fake metrics. To preview charts before logging real trades, click **Preview with Demo Dataset** on the Overview empty state (or in **Settings → Isolated Demo Dataset**). Every demo trade is tagged `DEMO` and can be removed in one click.
