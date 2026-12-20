import { z } from 'zod';

const optionalNullableNumber = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : NaN;
  })
  .refine((v) => v === null || Number.isFinite(v), { message: 'Must be a valid number' });

const optionalNullableString = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined) return null;
    const trimmed = String(val).trim();
    return trimmed === '' ? null : trimmed;
  });

export const executionSchema = z.object({
  id: z.string().optional(),
  exit_price: z.coerce.number().positive('Exit price must be positive'),
  lot_size: z.coerce.number().positive('Lot size must be positive'),
  exit_time: optionalNullableString.optional(),
  commission: z.coerce.number().min(0).default(0),
  fees: z.coerce.number().min(0).default(0),
  swap: z.coerce.number().default(0),
  notes: optionalNullableString.optional(),
});

export const tradeSchema = z.object({
  account_id: optionalNullableString.optional(),
  trade_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  instrument: z.string().min(2).max(20).transform((s) => s.toUpperCase().trim()),
  direction: z.enum(['buy', 'sell']),
  session: z.enum(['Asian', 'London', 'New York', 'London-NY Overlap', 'Off-Session']).default('London'),
  status: z.enum(['open', 'closed']).default('open'),

  // Section B: Market analysis
  htf_bias: optionalNullableString.optional(),
  entry_timeframe: optionalNullableString.optional(),
  market_structure: optionalNullableString.optional(),
  liquidity_event: optionalNullableString.optional(),
  entry_model: optionalNullableString.optional(),
  premium_discount: optionalNullableString.optional(),
  confluences: z.array(z.string().trim().min(1)).optional().default([]),

  // Section C: Execution
  entry_price: z.coerce.number().positive('Entry price must be positive'),
  stop_loss: optionalNullableNumber.optional(),
  take_profit: optionalNullableNumber.optional(),
  exit_price: optionalNullableNumber.optional(),
  lot_size: z.coerce.number().positive('Lot size must be positive'),
  entry_time: optionalNullableString.optional(),
  exit_time: optionalNullableString.optional(),
  commission: z.coerce.number().min(0).default(0),
  fees: z.coerce.number().min(0).default(0),
  swap: z.coerce.number().default(0),
  account_balance_at_entry: optionalNullableNumber.optional(),
  manual_risk_amount: optionalNullableNumber.optional(),
  manual_pnl_override: optionalNullableNumber.optional(),
  use_manual_pnl: z.boolean().optional().default(false),
  executions: z.array(executionSchema).optional().default([]),

  // Section D: Psychology
  confidence_level: optionalNullableNumber
    .optional()
    .refine((v) => v === null || v === undefined || (v >= 1 && v <= 10), {
      message: 'Confidence must be between 1 and 10',
    }),
  emotional_state: optionalNullableString.optional(),
  psych_fomo: z.boolean().optional().default(false),
  psych_revenge: z.boolean().optional().default(false),
  psych_hesitation: z.boolean().optional().default(false),
  psych_impatience: z.boolean().optional().default(false),
  psych_overconfidence: z.boolean().optional().default(false),
  psych_early_exit: z.boolean().optional().default(false),
  followed_trading_plan: z.boolean().optional().default(true),
  followed_risk_management: z.boolean().optional().default(true),
  psychology_tags: z.array(z.string()).optional().default([]),

  // Section E: Reasoning
  reason_for_entry: optionalNullableString.optional(),
  market_analysis: optionalNullableString.optional(),
  poi_justification: optionalNullableString.optional(),
  exit_reasoning: optionalNullableString.optional(),
  what_went_right: optionalNullableString.optional(),
  what_went_wrong: optionalNullableString.optional(),
  lessons_learned: optionalNullableString.optional(),
});

export const accountSchema = z.object({
  name: z.string().min(1).max(80).trim(),
  broker: optionalNullableString.optional(),
  account_type: z.enum(['live', 'funded', 'evaluation', 'demo']).default('live'),
  currency: z.string().min(3).max(5).default('USD').transform((s) => s.toUpperCase()),
  starting_balance: z.coerce.number().min(0),
  leverage: optionalNullableString.optional(),
  is_default: z.boolean().optional().default(false),
});

export const instrumentSchema = z.object({
  symbol: z.string().min(2).max(20).transform((s) => s.toUpperCase().trim()),
  display_name: z.string().min(1).max(80).trim(),
  asset_class: z.enum(['forex', 'metal', 'index', 'crypto', 'commodity', 'other']).default('forex'),
  contract_size: z.coerce.number().positive(),
  tick_size: z.coerce.number().positive(),
  tick_value: z.coerce.number().positive(),
  pip_size: z.coerce.number().positive(),
  digits: z.coerce.number().int().min(0).max(8).default(5),
  quote_currency: z.string().min(3).max(5).default('USD').transform((s) => s.toUpperCase()),
  conversion_rate_to_account: z.coerce.number().positive().default(1),
  default_commission: z.coerce.number().min(0).default(0),
});

export const settingsSchema = z.object({
  account_currency: z.string().min(3).max(5).optional(),
  starting_balance: z.coerce.number().min(0).optional(),
  default_risk_percent: z.coerce.number().positive().max(100).optional(),
  default_instrument: z.string().min(2).max(20).optional(),
  default_commission: z.coerce.number().min(0).optional(),
  timezone: z.string().min(1).max(60).optional(),
  date_format: z.string().min(4).max(24).optional(),
  theme: z.enum(['obsidian', 'slate']).optional(),
});

export const reviewSchema = z.object({
  what_went_well: optionalNullableString.optional(),
  what_went_wrong: optionalNullableString.optional(),
  what_i_learned: optionalNullableString.optional(),
  what_to_change: optionalNullableString.optional(),
  next_focus: optionalNullableString.optional(),
});

export const authSignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  full_name: z.string().min(1).max(80).trim().optional(),
});

export const authLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
