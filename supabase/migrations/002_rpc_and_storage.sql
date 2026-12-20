-- ============================================================================
-- EDGE JOURNAL — Storage Bucket & Transactional RPC
-- Migration: 002_rpc_and_storage.sql
-- ============================================================================

-- Private Storage bucket for trade screenshots (access via signed URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trade-screenshots',
  'trade-screenshots',
  false,
  10485760, -- 10 MB per screenshot
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

-- Storage RLS policies: enforce user folder prefix `<user_id>/<trade_id>/<filename>`
create policy "Users can view own screenshots"
  on storage.objects for select
  using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can upload own screenshots"
  on storage.objects for insert
  with check (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can update own screenshots"
  on storage.objects for update
  using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete own screenshots"
  on storage.objects for delete
  using (
    bucket_id = 'trade-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Transactional RPC to save a trade with its executions, confluences & psychology tags atomically
create or replace function public.upsert_trade_bundle(
  p_trade jsonb,
  p_executions jsonb default '[]'::jsonb,
  p_confluences jsonb default '[]'::jsonb,
  p_psychology_tags jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_trade_id uuid;
  v_ex jsonb;
  v_conf text;
  v_tag text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if (p_trade->>'id') is not null and (p_trade->>'id') <> '' then
    v_trade_id := (p_trade->>'id')::uuid;
    update public.trades
    set
      account_id = nullif(p_trade->>'account_id', '')::uuid,
      trade_date = coalesce((p_trade->>'trade_date')::date, trade_date),
      instrument = upper(coalesce(p_trade->>'instrument', instrument)),
      direction = coalesce(p_trade->>'direction', direction),
      session = coalesce(p_trade->>'session', session),
      status = coalesce(p_trade->>'status', status),
      htf_bias = nullif(p_trade->>'htf_bias', ''),
      entry_timeframe = nullif(p_trade->>'entry_timeframe', ''),
      market_structure = nullif(p_trade->>'market_structure', ''),
      liquidity_event = nullif(p_trade->>'liquidity_event', ''),
      entry_model = nullif(p_trade->>'entry_model', ''),
      premium_discount = nullif(p_trade->>'premium_discount', ''),
      entry_price = coalesce((p_trade->>'entry_price')::numeric, entry_price),
      stop_loss = nullif(p_trade->>'stop_loss', '')::numeric,
      take_profit = nullif(p_trade->>'take_profit', '')::numeric,
      exit_price = nullif(p_trade->>'exit_price', '')::numeric,
      lot_size = coalesce((p_trade->>'lot_size')::numeric, lot_size),
      entry_time = nullif(p_trade->>'entry_time', '')::timestamptz,
      exit_time = nullif(p_trade->>'exit_time', '')::timestamptz,
      commission = coalesce((p_trade->>'commission')::numeric, 0),
      fees = coalesce((p_trade->>'fees')::numeric, 0),
      swap = coalesce((p_trade->>'swap')::numeric, 0),
      account_balance_at_entry = nullif(p_trade->>'account_balance_at_entry', '')::numeric,
      manual_risk_amount = nullif(p_trade->>'manual_risk_amount', '')::numeric,
      manual_pnl_override = nullif(p_trade->>'manual_pnl_override', '')::numeric,
      use_manual_pnl = coalesce((p_trade->>'use_manual_pnl')::boolean, false),
      confidence_level = nullif(p_trade->>'confidence_level', '')::smallint,
      emotional_state = nullif(p_trade->>'emotional_state', ''),
      psych_fomo = coalesce((p_trade->>'psych_fomo')::boolean, false),
      psych_revenge = coalesce((p_trade->>'psych_revenge')::boolean, false),
      psych_hesitation = coalesce((p_trade->>'psych_hesitation')::boolean, false),
      psych_impatience = coalesce((p_trade->>'psych_impatience')::boolean, false),
      psych_overconfidence = coalesce((p_trade->>'psych_overconfidence')::boolean, false),
      psych_early_exit = coalesce((p_trade->>'psych_early_exit')::boolean, false),
      followed_trading_plan = coalesce((p_trade->>'followed_trading_plan')::boolean, true),
      followed_risk_management = coalesce((p_trade->>'followed_risk_management')::boolean, true),
      reason_for_entry = p_trade->>'reason_for_entry',
      market_analysis = p_trade->>'market_analysis',
      poi_justification = p_trade->>'poi_justification',
      exit_reasoning = p_trade->>'exit_reasoning',
      what_went_right = p_trade->>'what_went_right',
      what_went_wrong = p_trade->>'what_went_wrong',
      lessons_learned = p_trade->>'lessons_learned',
      is_demo = coalesce((p_trade->>'is_demo')::boolean, is_demo)
    where id = v_trade_id and user_id = v_user_id;

    if not found then
      raise exception 'Trade not found or access denied';
    end if;

    delete from public.trade_executions where trade_id = v_trade_id and user_id = v_user_id;
    delete from public.trade_confluences where trade_id = v_trade_id and user_id = v_user_id;
    delete from public.psychology_tags where trade_id = v_trade_id and user_id = v_user_id;
  else
    insert into public.trades (
      user_id, account_id, trade_date, instrument, direction, session, status,
      htf_bias, entry_timeframe, market_structure, liquidity_event, entry_model, premium_discount,
      entry_price, stop_loss, take_profit, exit_price, lot_size, entry_time, exit_time,
      commission, fees, swap, account_balance_at_entry, manual_risk_amount, manual_pnl_override, use_manual_pnl,
      confidence_level, emotional_state, psych_fomo, psych_revenge, psych_hesitation, psych_impatience,
      psych_overconfidence, psych_early_exit, followed_trading_plan, followed_risk_management,
      reason_for_entry, market_analysis, poi_justification, exit_reasoning,
      what_went_right, what_went_wrong, lessons_learned, is_demo
    ) values (
      v_user_id,
      nullif(p_trade->>'account_id', '')::uuid,
      coalesce((p_trade->>'trade_date')::date, current_date),
      upper(p_trade->>'instrument'),
      p_trade->>'direction',
      coalesce(p_trade->>'session', 'London'),
      coalesce(p_trade->>'status', 'open'),
      nullif(p_trade->>'htf_bias', ''),
      nullif(p_trade->>'entry_timeframe', ''),
      nullif(p_trade->>'market_structure', ''),
      nullif(p_trade->>'liquidity_event', ''),
      nullif(p_trade->>'entry_model', ''),
      nullif(p_trade->>'premium_discount', ''),
      (p_trade->>'entry_price')::numeric,
      nullif(p_trade->>'stop_loss', '')::numeric,
      nullif(p_trade->>'take_profit', '')::numeric,
      nullif(p_trade->>'exit_price', '')::numeric,
      (p_trade->>'lot_size')::numeric,
      nullif(p_trade->>'entry_time', '')::timestamptz,
      nullif(p_trade->>'exit_time', '')::timestamptz,
      coalesce((p_trade->>'commission')::numeric, 0),
      coalesce((p_trade->>'fees')::numeric, 0),
      coalesce((p_trade->>'swap')::numeric, 0),
      nullif(p_trade->>'account_balance_at_entry', '')::numeric,
      nullif(p_trade->>'manual_risk_amount', '')::numeric,
      nullif(p_trade->>'manual_pnl_override', '')::numeric,
      coalesce((p_trade->>'use_manual_pnl')::boolean, false),
      nullif(p_trade->>'confidence_level', '')::smallint,
      nullif(p_trade->>'emotional_state', ''),
      coalesce((p_trade->>'psych_fomo')::boolean, false),
      coalesce((p_trade->>'psych_revenge')::boolean, false),
      coalesce((p_trade->>'psych_hesitation')::boolean, false),
      coalesce((p_trade->>'psych_impatience')::boolean, false),
      coalesce((p_trade->>'psych_overconfidence')::boolean, false),
      coalesce((p_trade->>'psych_early_exit')::boolean, false),
      coalesce((p_trade->>'followed_trading_plan')::boolean, true),
      coalesce((p_trade->>'followed_risk_management')::boolean, true),
      p_trade->>'reason_for_entry',
      p_trade->>'market_analysis',
      p_trade->>'poi_justification',
      p_trade->>'exit_reasoning',
      p_trade->>'what_went_right',
      p_trade->>'what_went_wrong',
      p_trade->>'lessons_learned',
      coalesce((p_trade->>'is_demo')::boolean, false)
    )
    returning id into v_trade_id;
  end if;

  for v_ex in select * from jsonb_array_elements(coalesce(p_executions, '[]'::jsonb))
  loop
    insert into public.trade_executions (user_id, trade_id, exit_price, lot_size, exit_time, commission, fees, swap, notes)
    values (
      v_user_id,
      v_trade_id,
      (v_ex->>'exit_price')::numeric,
      (v_ex->>'lot_size')::numeric,
      nullif(v_ex->>'exit_time', '')::timestamptz,
      coalesce((v_ex->>'commission')::numeric, 0),
      coalesce((v_ex->>'fees')::numeric, 0),
      coalesce((v_ex->>'swap')::numeric, 0),
      v_ex->>'notes'
    );
  end loop;

  for v_conf in select jsonb_array_elements_text(coalesce(p_confluences, '[]'::jsonb))
  loop
    insert into public.trade_confluences (user_id, trade_id, label)
    values (v_user_id, v_trade_id, v_conf)
    on conflict (trade_id, label) do nothing;
  end loop;

  for v_tag in select jsonb_array_elements_text(coalesce(p_psychology_tags, '[]'::jsonb))
  loop
    insert into public.psychology_tags (user_id, trade_id, tag)
    values (v_user_id, v_trade_id, v_tag)
    on conflict (trade_id, tag) do nothing;
  end loop;

  return v_trade_id;
end;
$$;
