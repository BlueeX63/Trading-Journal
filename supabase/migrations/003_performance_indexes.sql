-- ============================================================================
-- EDGE JOURNAL — Performance Indexes
-- Migration: 003_performance_indexes.sql
-- Covers foreign-key + RLS composite lookups for fast trade joins and queries.
-- ============================================================================

create index if not exists idx_trades_user_date_created
  on public.trades(user_id, trade_date desc, created_at desc);

create index if not exists idx_trades_user_demo
  on public.trades(user_id, is_demo)
  where is_demo = true;

create index if not exists idx_trade_executions_user_trade
  on public.trade_executions(user_id, trade_id);

create index if not exists idx_trade_confluences_user_trade
  on public.trade_confluences(user_id, trade_id);

create index if not exists idx_psychology_tags_user_trade
  on public.psychology_tags(user_id, trade_id);

create index if not exists idx_trade_screenshots_user_trade
  on public.trade_screenshots(user_id, trade_id);
