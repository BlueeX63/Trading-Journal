-- ============================================================================
-- EDGE JOURNAL — Supabase PostgreSQL Initial Schema
-- Migration: 001_initial_schema.sql
-- Covers all 11 tables, constraints, indexes, triggers, safe trade_ref seq,
-- and strict Row Level Security (RLS) policies.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper trigger function for updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- Safe per-user sequential trade reference generator (EJ-000001, EJ-000002, ...)
create table if not exists public.user_trade_counters (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_number bigint not null default 0,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.user_trade_counters enable row level security;

create policy "Users view own trade counter"
  on public.user_trade_counters for select
  using (auth.uid() = user_id);

create or replace function public.next_trade_ref(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next bigint;
begin
  insert into public.user_trade_counters (user_id, last_number)
  values (p_user_id, 1)
  on conflict (user_id)
  do update set
    last_number = public.user_trade_counters.last_number + 1,
    updated_at = timezone('utc', now())
  returning last_number into v_next;

  return 'EJ-' || lpad(v_next::text, 6, '0');
end;
$$;

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  trader_handle text,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile, default settings & primary account on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.trading_accounts (user_id, name, broker, currency, starting_balance, is_default)
  values (new.id, 'Primary SMC Account', 'Personal', 'USD', 10000.00, true);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. TRADING ACCOUNTS
create table if not exists public.trading_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  broker text,
  account_type text not null default 'live' check (account_type in ('live', 'funded', 'evaluation', 'demo')),
  currency text not null default 'USD',
  starting_balance numeric(18, 2) not null default 10000.00 check (starting_balance >= 0),
  leverage text default '1:100',
  is_default boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_trading_accounts_user on public.trading_accounts(user_id);

create trigger trg_trading_accounts_updated_at
  before update on public.trading_accounts
  for each row execute function public.set_updated_at();

-- 3. INSTRUMENTS (User-customizable contract specifications)
create table if not exists public.instruments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  display_name text not null,
  asset_class text not null default 'forex' check (asset_class in ('forex', 'metal', 'index', 'crypto', 'commodity', 'other')),
  contract_size numeric(18, 6) not null default 100000 check (contract_size > 0),
  tick_size numeric(18, 8) not null default 0.00001 check (tick_size > 0),
  tick_value numeric(18, 6) not null default 1 check (tick_value > 0),
  pip_size numeric(18, 8) not null default 0.0001 check (pip_size > 0),
  digits integer not null default 5 check (digits >= 0 and digits <= 8),
  quote_currency text not null default 'USD',
  conversion_rate_to_account numeric(18, 8) not null default 1 check (conversion_rate_to_account > 0),
  default_commission numeric(12, 4) not null default 0 check (default_commission >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, symbol)
);

create index idx_instruments_user_symbol on public.instruments(user_id, symbol);

create trigger trg_instruments_updated_at
  before update on public.instruments
  for each row execute function public.set_updated_at();

-- 4. TRADES
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.trading_accounts(id) on delete set null,
  trade_ref text not null,
  trade_date date not null default current_date,
  instrument text not null,
  direction text not null check (direction in ('buy', 'sell')),
  session text not null default 'London' check (session in ('Asian', 'London', 'New York', 'London-NY Overlap', 'Off-Session')),
  status text not null default 'open' check (status in ('open', 'closed')),

  -- Market analysis (SMC)
  htf_bias text check (htf_bias in ('Bullish', 'Bearish', 'Ranging', 'Neutral')),
  entry_timeframe text,
  market_structure text,
  liquidity_event text,
  entry_model text,
  premium_discount text check (premium_discount in ('Premium', 'Discount', 'Equilibrium')),

  -- Execution
  entry_price numeric(18, 8) not null check (entry_price > 0),
  stop_loss numeric(18, 8) check (stop_loss > 0),
  take_profit numeric(18, 8) check (take_profit > 0),
  exit_price numeric(18, 8) check (exit_price > 0),
  lot_size numeric(18, 4) not null check (lot_size > 0),
  entry_time timestamptz,
  exit_time timestamptz,
  commission numeric(14, 4) not null default 0 check (commission >= 0),
  fees numeric(14, 4) not null default 0 check (fees >= 0),
  swap numeric(14, 4) not null default 0,
  account_balance_at_entry numeric(18, 2),
  manual_risk_amount numeric(18, 2) check (manual_risk_amount >= 0),
  manual_pnl_override numeric(18, 2),
  use_manual_pnl boolean not null default false,

  -- Psychology
  confidence_level smallint check (confidence_level between 1 and 10),
  emotional_state text,
  psych_fomo boolean not null default false,
  psych_revenge boolean not null default false,
  psych_hesitation boolean not null default false,
  psych_impatience boolean not null default false,
  psych_overconfidence boolean not null default false,
  psych_early_exit boolean not null default false,
  followed_trading_plan boolean not null default true,
  followed_risk_management boolean not null default true,

  -- Trade reasoning & notes
  reason_for_entry text,
  market_analysis text,
  poi_justification text,
  exit_reasoning text,
  what_went_right text,
  what_went_wrong text,
  lessons_learned text,

  is_demo boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),

  unique (user_id, trade_ref)
);

create index idx_trades_user_date on public.trades(user_id, trade_date desc);
create index idx_trades_user_instrument on public.trades(user_id, instrument);
create index idx_trades_user_status on public.trades(user_id, status);
create index idx_trades_user_session on public.trades(user_id, session);
create index idx_trades_user_model on public.trades(user_id, entry_model);

create or replace function public.assign_trade_ref()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.trade_ref is null or btrim(new.trade_ref) = '' then
    new.trade_ref = public.next_trade_ref(new.user_id);
  end if;
  return new;
end;
$$;

create trigger trg_trades_assign_ref
  before insert on public.trades
  for each row execute function public.assign_trade_ref();

create trigger trg_trades_updated_at
  before update on public.trades
  for each row execute function public.set_updated_at();

-- 5. TRADE EXECUTIONS (Partial Exits / Scale-outs)
create table if not exists public.trade_executions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  exit_price numeric(18, 8) not null check (exit_price > 0),
  lot_size numeric(18, 4) not null check (lot_size > 0),
  exit_time timestamptz,
  commission numeric(14, 4) not null default 0 check (commission >= 0),
  fees numeric(14, 4) not null default 0 check (fees >= 0),
  swap numeric(14, 4) not null default 0,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_trade_executions_trade on public.trade_executions(trade_id);
create trigger trg_trade_executions_updated_at
  before update on public.trade_executions
  for each row execute function public.set_updated_at();

-- 6. TRADE SCREENSHOTS (Metadata pointing to private Storage bucket)
create table if not exists public.trade_screenshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  category text not null default 'entry' check (category in ('before_entry', 'entry', 'exit', 'additional')),
  storage_path text not null,
  original_filename text,
  mime_type text,
  file_size bigint,
  caption text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_trade_screenshots_trade on public.trade_screenshots(trade_id);
create trigger trg_trade_screenshots_updated_at
  before update on public.trade_screenshots
  for each row execute function public.set_updated_at();

-- 7. TRADE CONFLUENCES (Normalized multi-select confluence tags per trade)
create table if not exists public.trade_confluences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  label text not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (trade_id, label)
);

create index idx_trade_confluences_trade on public.trade_confluences(trade_id);

-- 8. PSYCHOLOGY TAGS (Normalized behavioural tags per trade)
create table if not exists public.psychology_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  tag text not null,
  severity smallint not null default 1 check (severity between 1 and 5),
  created_at timestamptz not null default timezone('utc', now()),
  unique (trade_id, tag)
);

create index idx_psychology_tags_trade on public.psychology_tags(trade_id);

-- 9. WEEKLY REVIEWS
create table if not exists public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  week_end date not null,
  iso_week text not null,
  stats_snapshot jsonb not null default '{}'::jsonb,
  what_went_well text,
  what_went_wrong text,
  what_i_learned text,
  what_to_change text,
  next_focus text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, week_start)
);

create index idx_weekly_reviews_user on public.weekly_reviews(user_id, week_start desc);
create trigger trg_weekly_reviews_updated_at
  before update on public.weekly_reviews
  for each row execute function public.set_updated_at();

-- 10. MONTHLY REVIEWS
create table if not exists public.monthly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month_key text not null, -- YYYY-MM
  stats_snapshot jsonb not null default '{}'::jsonb,
  what_went_well text,
  what_went_wrong text,
  what_i_learned text,
  what_to_change text,
  next_focus text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, month_key)
);

create index idx_monthly_reviews_user on public.monthly_reviews(user_id, month_key desc);
create trigger trg_monthly_reviews_updated_at
  before update on public.monthly_reviews
  for each row execute function public.set_updated_at();

-- 11. USER SETTINGS
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_currency text not null default 'USD',
  starting_balance numeric(18, 2) not null default 10000.00 check (starting_balance >= 0),
  default_risk_percent numeric(6, 3) not null default 1.000 check (default_risk_percent > 0 and default_risk_percent <= 100),
  default_instrument text not null default 'XAUUSD',
  default_commission numeric(12, 4) not null default 0 check (default_commission >= 0),
  timezone text not null default 'UTC',
  date_format text not null default 'yyyy-MM-dd',
  theme text not null default 'obsidian' check (theme in ('obsidian', 'slate')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — Strictly Owner-Only Access
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.trading_accounts enable row level security;
alter table public.instruments enable row level security;
alter table public.trades enable row level security;
alter table public.trade_executions enable row level security;
alter table public.trade_screenshots enable row level security;
alter table public.trade_confluences enable row level security;
alter table public.psychology_tags enable row level security;
alter table public.weekly_reviews enable row level security;
alter table public.monthly_reviews enable row level security;
alter table public.user_settings enable row level security;

-- profiles
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- user_settings
create policy "settings_all_own" on public.user_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- trading_accounts
create policy "accounts_all_own" on public.trading_accounts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- instruments
create policy "instruments_all_own" on public.instruments for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- trades
create policy "trades_all_own" on public.trades for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- trade_executions
create policy "executions_all_own" on public.trade_executions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- trade_screenshots
create policy "screenshots_all_own" on public.trade_screenshots for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- trade_confluences
create policy "confluences_all_own" on public.trade_confluences for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- psychology_tags
create policy "psychology_tags_all_own" on public.psychology_tags for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- weekly_reviews
create policy "weekly_reviews_all_own" on public.weekly_reviews for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- monthly_reviews
create policy "monthly_reviews_all_own" on public.monthly_reviews for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
