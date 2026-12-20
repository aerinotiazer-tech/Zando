-- Zando Multi-Tenant SaaS Schema for Supabase (PostgreSQL)
-- Run this script once in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- 1. Shops (tenants)
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  city text not null default 'Niamey' check (char_length(city) <= 80),
  phone text check (phone is null or char_length(phone) <= 32),
  currency text not null default 'FCFA',
  plan text not null default 'free' check (plan in ('free', 'pro')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Shop members (future-proof multi-user roles per shop)
create table if not exists public.shop_members (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'manager', 'cashier')),
  created_at timestamptz not null default now(),
  unique (shop_id, user_id)
);

-- Helper: check if the authenticated user belongs to a shop
create or replace function public.is_shop_member(target_shop_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.shops s
    where s.id = target_shop_id and s.owner_id = auth.uid()
  ) or exists (
    select 1 from public.shop_members m
    where m.shop_id = target_shop_id and m.user_id = auth.uid()
  );
$$;

-- 3. Products
create table if not exists public.products (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (char_length(name) <= 120),
  unit text not null default 'unité' check (char_length(unit) <= 40),
  stock numeric not null default 0 check (stock >= 0),
  buy_price numeric not null default 0 check (buy_price >= 0),
  sell_price numeric not null default 0 check (sell_price >= 0),
  alert_threshold numeric not null default 3 check (alert_threshold >= 0),
  updated_at timestamptz not null default now()
);
create index if not exists idx_products_shop on public.products(shop_id);

-- 4. Customers
create table if not exists public.customers (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (char_length(name) <= 120),
  phone text check (phone is null or char_length(phone) <= 32),
  created_at timestamptz not null default now()
);
create index if not exists idx_customers_shop on public.customers(shop_id);

-- 5. Sales
create table if not exists public.sales (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id text references public.products(id) on delete set null,
  product_name text not null check (char_length(product_name) <= 120),
  quantity numeric not null check (quantity > 0),
  unit_price numeric not null default 0 check (unit_price >= 0),
  unit_cost numeric not null default 0 check (unit_cost >= 0),
  total numeric not null default 0 check (total >= 0),
  paid_amount numeric not null default 0 check (paid_amount >= 0),
  customer_id text references public.customers(id) on delete set null,
  customer_name text check (customer_name is null or char_length(customer_name) <= 120),
  paid boolean not null default true,
  debt_id text,
  date timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual', 'ai', 'demo'))
);
create index if not exists idx_sales_shop_date on public.sales(shop_id, date desc);

-- 6. Purchases
create table if not exists public.purchases (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  product_id text references public.products(id) on delete set null,
  product_name text not null check (char_length(product_name) <= 120),
  quantity numeric not null check (quantity > 0),
  unit_price numeric not null default 0 check (unit_price >= 0),
  total numeric not null default 0 check (total >= 0),
  date timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual', 'ai', 'demo'))
);
create index if not exists idx_purchases_shop_date on public.purchases(shop_id, date desc);

-- 7. Expenses
create table if not exists public.expenses (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  label text not null check (char_length(label) <= 160),
  category text not null default 'autre' check (category in ('loyer', 'electricite', 'transport', 'salaires', 'autre')),
  amount numeric not null default 0 check (amount >= 0),
  date timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual', 'ai', 'demo'))
);
create index if not exists idx_expenses_shop_date on public.expenses(shop_id, date desc);

-- 8. Debts
create table if not exists public.debts (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id text not null references public.customers(id) on delete cascade,
  customer_name text not null check (char_length(customer_name) <= 120),
  product_name text not null check (char_length(product_name) <= 120),
  quantity numeric not null default 1 check (quantity > 0),
  original_amount numeric not null default 0 check (original_amount >= 0),
  amount numeric not null default 0 check (amount >= 0),
  paid boolean not null default false,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  sale_id text,
  source text not null default 'manual' check (source in ('manual', 'ai', 'demo'))
);
create index if not exists idx_debts_shop_paid on public.debts(shop_id, paid);

-- 9. Debt Payments
create table if not exists public.debt_payments (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  debt_id text not null references public.debts(id) on delete cascade,
  customer_id text not null references public.customers(id) on delete cascade,
  customer_name text not null check (char_length(customer_name) <= 120),
  amount numeric not null default 0 check (amount > 0),
  date timestamptz not null default now()
);
create index if not exists idx_debt_payments_shop_date on public.debt_payments(shop_id, date desc);

-- 10. Persistent AI Chat Messages
create table if not exists public.chat_messages (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'error')),
  text text not null,
  is_voice boolean not null default false,
  ai_response jsonb,
  confirmation_state text,
  data_card jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_chat_shop_date on public.chat_messages(shop_id, created_at desc);

-- 11. Shop Snapshot Notification State
create table if not exists public.shop_notifications (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  last_action jsonb,
  updated_at timestamptz not null default now()
);

-- 12. AI Usage Logs (future SaaS metering / billing)
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.shops(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  provider text not null,
  transcription_provider text,
  intent text,
  created_at timestamptz not null default now()
);

-- Row Level Security (strict per-shop isolation)
alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.purchases enable row level security;
alter table public.expenses enable row level security;
alter table public.debts enable row level security;
alter table public.debt_payments enable row level security;
alter table public.chat_messages enable row level security;
alter table public.shop_notifications enable row level security;
alter table public.ai_usage_logs enable row level security;

drop policy if exists "shops_select_member" on public.shops;
create policy "shops_select_member" on public.shops for select using (owner_id = auth.uid() or public.is_shop_member(id));
drop policy if exists "shops_insert_owner" on public.shops;
create policy "shops_insert_owner" on public.shops for insert with check (owner_id = auth.uid());
drop policy if exists "shops_update_owner" on public.shops;
create policy "shops_update_owner" on public.shops for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "shops_delete_owner" on public.shops;
create policy "shops_delete_owner" on public.shops for delete using (owner_id = auth.uid());

drop policy if exists "members_select" on public.shop_members;
create policy "members_select" on public.shop_members for select using (user_id = auth.uid() or public.is_shop_member(shop_id));
drop policy if exists "members_manage_owner" on public.shop_members;
create policy "members_manage_owner" on public.shop_members for all using (
  exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid())
);

drop policy if exists "products_rw" on public.products;
create policy "products_rw" on public.products for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "customers_rw" on public.customers;
create policy "customers_rw" on public.customers for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "sales_rw" on public.sales;
create policy "sales_rw" on public.sales for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "purchases_rw" on public.purchases;
create policy "purchases_rw" on public.purchases for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "expenses_rw" on public.expenses;
create policy "expenses_rw" on public.expenses for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "debts_rw" on public.debts;
create policy "debts_rw" on public.debts for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "debt_payments_rw" on public.debt_payments;
create policy "debt_payments_rw" on public.debt_payments for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "chat_messages_rw" on public.chat_messages;
create policy "chat_messages_rw" on public.chat_messages for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "notifications_rw" on public.shop_notifications;
create policy "notifications_rw" on public.shop_notifications for all using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists "ai_usage_select" on public.ai_usage_logs;
create policy "ai_usage_select" on public.ai_usage_logs for select using (user_id = auth.uid() or public.is_shop_member(shop_id));
drop policy if exists "ai_usage_insert" on public.ai_usage_logs;
create policy "ai_usage_insert" on public.ai_usage_logs for insert with check (user_id = auth.uid());

-- 13. User Onboarding Profiles (acquisition source, goals, business type)
create table if not exists public.user_onboarding (
  user_id uuid primary key references auth.users(id) on delete cascade,
  shop_id uuid references public.shops(id) on delete set null,
  business_type text not null default 'epicerie',
  acquisition_source text not null default 'autre',
  goals jsonb not null default '[]'::jsonb,
  shop_size text not null default 'starter' check (shop_size in ('starter', 'established', 'multi')),
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_onboarding enable row level security;
drop policy if exists "onboarding_self_select" on public.user_onboarding;
create policy "onboarding_self_select" on public.user_onboarding for select using (user_id = auth.uid());
drop policy if exists "onboarding_self_insert" on public.user_onboarding;
create policy "onboarding_self_insert" on public.user_onboarding for insert with check (user_id = auth.uid());
drop policy if exists "onboarding_self_update" on public.user_onboarding;
create policy "onboarding_self_update" on public.user_onboarding for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Optional profile columns on shops (safe to run on existing databases)
alter table public.shops add column if not exists business_type text;
alter table public.shops add column if not exists acquisition_source text;
alter table public.shops add column if not exists shop_size text;

-- 14. Admin allowlist for Ambassador approvals & payouts
create table if not exists public.admin_emails (
  email text primary key
);
insert into public.admin_emails (email)
values ('rachidlemonteur@gmail.com'), ('rachid.rad@icloud.com')
on conflict do nothing;

alter table public.admin_emails enable row level security;
drop policy if exists "admin_emails_self_read" on public.admin_emails;
create policy "admin_emails_self_read" on public.admin_emails
  for select using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

create or replace function public.is_zando_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.admin_emails
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 15. Referral profiles (1 per user)
create table if not exists public.referral_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  referral_code text unique not null check (char_length(referral_code) between 3 and 24),
  referred_by_code text,
  referred_by_user_id uuid references auth.users(id) on delete set null,
  pro_bonus_days integer not null default 0 check (pro_bonus_days >= 0),
  reward_balance_fcfa numeric not null default 0 check (reward_balance_fcfa >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.referral_profiles enable row level security;
drop policy if exists "ref_profile_select_own" on public.referral_profiles;
create policy "ref_profile_select_own" on public.referral_profiles
  for select using (user_id = auth.uid() or public.is_zando_admin());
drop policy if exists "ref_profile_insert_own" on public.referral_profiles;
create policy "ref_profile_insert_own" on public.referral_profiles
  for insert with check (user_id = auth.uid() and pro_bonus_days = 0 and reward_balance_fcfa = 0);

-- 16. Referrals ledger
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  referrer_code text not null,
  referred_user_id uuid not null unique references auth.users(id) on delete cascade,
  referred_shop_id uuid references public.shops(id) on delete set null,
  referred_shop_name text,
  referred_city text,
  status text not null default 'shop_active' check (status in ('signed_up', 'shop_active', 'pro_converted')),
  referrer_reward_days integer not null default 30,
  commission_fcfa numeric not null default 0,
  created_at timestamptz not null default now(),
  activated_at timestamptz default now()
);
create index if not exists idx_referrals_referrer on public.referrals(referrer_user_id, created_at desc);

alter table public.referrals enable row level security;
drop policy if exists "referrals_select_own" on public.referrals;
create policy "referrals_select_own" on public.referrals
  for select using (referrer_user_id = auth.uid() or referred_user_id = auth.uid() or public.is_zando_admin());

-- 17. Ambassador accounts & applications
create table if not exists public.ambassador_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null check (char_length(full_name) between 2 and 120),
  city text not null default 'Niamey' check (char_length(city) <= 80),
  phone text not null check (char_length(phone) <= 32),
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'tiktok', 'facebook', 'terrain', 'autre')),
  handle text,
  custom_code text unique not null check (char_length(custom_code) between 3 and 24),
  status text not null default 'pending' check (status in ('pending', 'active', 'paused', 'rejected')),
  tier text not null default 'terrain' check (tier in ('terrain', 'createur', 'partenaire')),
  commission_per_shop_fcfa numeric not null default 1000 check (commission_per_shop_fcfa >= 0),
  pro_revshare_percent numeric not null default 20 check (pro_revshare_percent >= 0 and pro_revshare_percent <= 50),
  payout_method text not null default 'airtel_money' check (payout_method in ('airtel_money', 'moov_money', 'nita', 'amana')),
  payout_account text,
  notes text,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);

alter table public.ambassador_profiles enable row level security;
drop policy if exists "ambassador_select_own" on public.ambassador_profiles;
create policy "ambassador_select_own" on public.ambassador_profiles
  for select using (user_id = auth.uid() or public.is_zando_admin());
drop policy if exists "ambassador_insert_own" on public.ambassador_profiles;
create policy "ambassador_insert_own" on public.ambassador_profiles
  for insert with check (user_id = auth.uid() and status = 'pending');
drop policy if exists "ambassador_update_own" on public.ambassador_profiles;
create policy "ambassador_update_own" on public.ambassador_profiles
  for update using (user_id = auth.uid() or public.is_zando_admin())
  with check (
    public.is_zando_admin()
    or (user_id = auth.uid() and status in ('pending', 'active', 'paused'))
  );

-- 18. Ambassador payouts
create table if not exists public.ambassador_payouts (
  id uuid primary key default gen_random_uuid(),
  ambassador_user_id uuid not null references auth.users(id) on delete cascade,
  amount_fcfa numeric not null check (amount_fcfa >= 1000),
  payout_method text not null check (payout_method in ('airtel_money', 'moov_money', 'nita', 'amana')),
  payout_account text not null check (char_length(payout_account) between 4 and 120),
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists idx_payouts_ambassador on public.ambassador_payouts(ambassador_user_id, created_at desc);

alter table public.ambassador_payouts enable row level security;
drop policy if exists "payouts_select_own" on public.ambassador_payouts;
create policy "payouts_select_own" on public.ambassador_payouts
  for select using (ambassador_user_id = auth.uid() or public.is_zando_admin());

-- RPC: Public referral code validation (no private PII leaked)
create or replace function public.validate_referral_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9_-]', '', 'g'));
  v_ambassador record;
  v_ref record;
begin
  if char_length(v_code) < 3 then
    return jsonb_build_object('valid', false);
  end if;

  select full_name, custom_code into v_ambassador
  from public.ambassador_profiles
  where upper(custom_code) = v_code and status = 'active'
  limit 1;

  if found then
    return jsonb_build_object(
      'valid', true,
      'code', v_ambassador.custom_code,
      'is_ambassador', true,
      'referrer_name', v_ambassador.full_name
    );
  end if;

  select referral_code into v_ref
  from public.referral_profiles
  where upper(referral_code) = v_code
  limit 1;

  if found then
    return jsonb_build_object(
      'valid', true,
      'code', v_ref.referral_code,
      'is_ambassador', false,
      'referrer_name', null
    );
  end if;

  return jsonb_build_object('valid', false);
end;
$$;

grant execute on function public.validate_referral_code(text) to anon, authenticated;

-- RPC: Atomic referral claim upon onboarding completion
create or replace function public.claim_referral_code(
  p_code text,
  p_shop_id uuid,
  p_shop_name text,
  p_city text default 'Niamey'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9_-]', '', 'g'));
  v_referrer_id uuid;
  v_canonical_code text;
  v_commission numeric := 0;
  v_bonus_days integer := 30;
  v_already uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if char_length(v_code) < 3 then
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;

  select id into v_already from public.referrals where referred_user_id = v_uid limit 1;
  if found then
    return jsonb_build_object('ok', true, 'already_claimed', true);
  end if;

  select user_id, custom_code, commission_per_shop_fcfa
  into v_referrer_id, v_canonical_code, v_commission
  from public.ambassador_profiles
  where upper(custom_code) = v_code and status = 'active'
  limit 1;

  if v_referrer_id is null then
    select user_id, referral_code
    into v_referrer_id, v_canonical_code
    from public.referral_profiles
    where upper(referral_code) = v_code
    limit 1;
  end if;

  if v_referrer_id is null then
    return jsonb_build_object('ok', false, 'error', 'code_not_found');
  end if;

  if v_referrer_id = v_uid then
    return jsonb_build_object('ok', false, 'error', 'self_referral');
  end if;

  insert into public.referrals (
    referrer_user_id,
    referrer_code,
    referred_user_id,
    referred_shop_id,
    referred_shop_name,
    referred_city,
    status,
    referrer_reward_days,
    commission_fcfa,
    activated_at
  ) values (
    v_referrer_id,
    v_canonical_code,
    v_uid,
    p_shop_id,
    coalesce(nullif(trim(p_shop_name), ''), 'Boutique'),
    coalesce(nullif(trim(p_city), ''), 'Niamey'),
    'shop_active',
    v_bonus_days,
    coalesce(v_commission, 0),
    now()
  );

  insert into public.referral_profiles (user_id, referral_code, pro_bonus_days, reward_balance_fcfa)
  values (v_referrer_id, v_canonical_code, v_bonus_days, coalesce(v_commission, 0))
  on conflict (user_id) do update
    set pro_bonus_days = public.referral_profiles.pro_bonus_days + v_bonus_days,
        reward_balance_fcfa = public.referral_profiles.reward_balance_fcfa + coalesce(v_commission, 0),
        updated_at = now();

  insert into public.referral_profiles (
    user_id,
    referral_code,
    referred_by_code,
    referred_by_user_id,
    pro_bonus_days
  )
  values (
    v_uid,
    'ZANDO-' || upper(substr(replace(v_uid::text, '-', ''), 1, 6)),
    v_canonical_code,
    v_referrer_id,
    14
  )
  on conflict (user_id) do update
    set referred_by_code = coalesce(public.referral_profiles.referred_by_code, v_canonical_code),
        referred_by_user_id = coalesce(public.referral_profiles.referred_by_user_id, v_referrer_id),
        pro_bonus_days = greatest(public.referral_profiles.pro_bonus_days, 14),
        updated_at = now();

  return jsonb_build_object(
    'ok', true,
    'referrer_code', v_canonical_code,
    'commission_fcfa', coalesce(v_commission, 0),
    'welcome_bonus_days', 14
  );
end;
$$;

grant execute on function public.claim_referral_code(text, uuid, text, text) to authenticated;

-- RPC: Request payout safely from available ambassador balance
create or replace function public.request_ambassador_payout(
  p_amount numeric,
  p_method text,
  p_account text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_earned numeric := 0;
  v_committed numeric := 0;
  v_available numeric := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Session expirée.');
  end if;
  select status into v_status from public.ambassador_profiles where user_id = v_uid;
  if v_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'error', 'Compte ambassadeur non actif.');
  end if;
  if p_amount is null or p_amount < 1000 then
    return jsonb_build_object('ok', false, 'error', 'Montant minimum de retrait : 1 000 FCFA.');
  end if;

  select coalesce(reward_balance_fcfa, 0) into v_earned
  from public.referral_profiles where user_id = v_uid;
  select coalesce(sum(amount_fcfa), 0) into v_committed
  from public.ambassador_payouts
  where ambassador_user_id = v_uid and status in ('pending', 'paid');

  v_available := coalesce(v_earned, 0) - coalesce(v_committed, 0);
  if p_amount > v_available then
    return jsonb_build_object('ok', false, 'error', 'Solde disponible insuffisant.');
  end if;

  insert into public.ambassador_payouts (ambassador_user_id, amount_fcfa, payout_method, payout_account)
  values (v_uid, p_amount, p_method, trim(p_account));

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.request_ambassador_payout(numeric, text, text) to authenticated;

-- RPC: Admin actions (founder accounts in admin_emails only)
create or replace function public.admin_review_ambassador(
  p_user_id uuid,
  p_status text,
  p_commission numeric default 1000,
  p_revshare numeric default 20,
  p_tier text default 'terrain'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if not public.is_zando_admin() then
    return jsonb_build_object('ok', false, 'error', 'Accès administrateur requis.');
  end if;

  update public.ambassador_profiles
  set status = p_status,
      commission_per_shop_fcfa = greatest(0, coalesce(p_commission, 1000)),
      pro_revshare_percent = greatest(0, least(50, coalesce(p_revshare, 20))),
      tier = coalesce(p_tier, 'terrain'),
      approved_at = case when p_status = 'active' then coalesce(approved_at, now()) else approved_at end
  where user_id = p_user_id
  returning custom_code into v_code;

  if p_status = 'active' and v_code is not null then
    insert into public.referral_profiles (user_id, referral_code)
    values (p_user_id, v_code)
    on conflict (user_id) do update
      set referral_code = v_code,
          updated_at = now();
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_review_ambassador(uuid, text, numeric, numeric, text) to authenticated;

create or replace function public.admin_mark_payout_paid(
  p_payout_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_zando_admin() then
    return jsonb_build_object('ok', false, 'error', 'Accès administrateur requis.');
  end if;

  update public.ambassador_payouts
  set status = p_status,
      paid_at = case when p_status = 'paid' then now() else null end
  where id = p_payout_id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_mark_payout_paid(uuid, text) to authenticated;


