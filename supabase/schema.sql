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
create index if not exists idx_ai_usage_user_date on public.ai_usage_logs(user_id, created_at desc);
create index if not exists idx_ai_usage_shop on public.ai_usage_logs(shop_id);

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
) with check (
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
drop policy if exists "onboarding_self_delete" on public.user_onboarding;
create policy "onboarding_self_delete" on public.user_onboarding for delete using (user_id = auth.uid());

-- Optional profile columns on shops (safe to run on existing databases)
alter table public.shops add column if not exists business_type text;
alter table public.shops add column if not exists acquisition_source text;
alter table public.shops add column if not exists shop_size text;

-- 14. Admin allowlist for Ambassador approvals & Admin dashboard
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

-- Helper: unique 6-character code (uppercase A-Z & 2-9 without 0/O/1/I)
create or replace function public.generate_referral_code_6()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i integer;
  v_idx integer;
  v_tries integer := 0;
begin
  loop
    v_tries := v_tries + 1;
    v_code := '';
    for v_i in 1..6 loop
      v_idx := 1 + floor(random() * length(v_alphabet))::integer;
      v_code := v_code || substr(v_alphabet, least(length(v_alphabet), v_idx), 1);
    end loop;

    exit when not exists (
      select 1 from public.referral_profiles where upper(referral_code) = v_code
    ) and not exists (
      select 1 from public.ambassador_profiles where upper(custom_code) = v_code
    );

    if v_tries > 40 then
      raise exception 'Impossible de générer un code unique.';
    end if;
  end loop;
  return v_code;
end;
$$;

-- 15. Referral profiles (1 per user, auto-created at signup with 6-char code)
create table if not exists public.referral_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  referral_code text unique not null check (char_length(referral_code) between 3 and 24),
  type_compte text not null default 'normal' check (type_compte in ('normal', 'ambassadeur')),
  premium_jusqu_au timestamptz,
  referred_by_code text,
  referred_by_user_id uuid references auth.users(id) on delete set null,
  pro_bonus_days integer not null default 0 check (pro_bonus_days >= 0),
  reward_balance_fcfa numeric not null default 0 check (reward_balance_fcfa >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.referral_profiles add column if not exists type_compte text not null default 'normal';
alter table public.referral_profiles drop constraint if exists referral_profiles_type_compte_check;
alter table public.referral_profiles add constraint referral_profiles_type_compte_check
  check (type_compte in ('normal', 'ambassadeur'));
alter table public.referral_profiles add column if not exists premium_jusqu_au timestamptz;

alter table public.referral_profiles enable row level security;
drop policy if exists "ref_profile_select_own" on public.referral_profiles;
create policy "ref_profile_select_own" on public.referral_profiles
  for select using (user_id = auth.uid() or public.is_zando_admin());
drop policy if exists "ref_profile_insert_own" on public.referral_profiles;
create policy "ref_profile_insert_own" on public.referral_profiles
  for insert with check (
    user_id = auth.uid()
    and type_compte = 'normal'
    and premium_jusqu_au is null
    and pro_bonus_days = 0
    and reward_balance_fcfa = 0
  );

-- Auto-assign a 6-char code to every new user upon auth signup
create or replace function public.handle_new_user_referral()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.referral_profiles (user_id, referral_code, type_compte)
  values (new.id, public.generate_referral_code_6(), 'normal')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_referral on auth.users;
create trigger on_auth_user_created_referral
  after insert on auth.users
  for each row execute function public.handle_new_user_referral();

-- 16. Table "parrainages" (exact server-enforced referral ledger, 1 parrain max per filleul)
create table if not exists public.parrainages (
  id uuid primary key default gen_random_uuid(),
  parrain_id uuid not null references auth.users(id) on delete cascade,
  filleul_id uuid not null unique references auth.users(id) on delete cascade,
  filleul_shop_id uuid references public.shops(id) on delete set null,
  filleul_nom text not null default 'Boutique',
  code_utilise text not null,
  statut text not null default 'inscrit' check (statut in ('inscrit', 'actif', 'récompensé')),
  ventes_count integer not null default 0 check (ventes_count >= 0),
  date_creation timestamptz not null default now(),
  date_activation timestamptz,
  notifie_parrain boolean not null default false
);
create index if not exists idx_parrainages_parrain on public.parrainages(parrain_id, date_creation desc);
create index if not exists idx_parrainages_statut on public.parrainages(statut, date_activation desc);

alter table public.parrainages enable row level security;
drop policy if exists "parrainages_select_own" on public.parrainages;
create policy "parrainages_select_own" on public.parrainages
  for select using (parrain_id = auth.uid() or public.is_zando_admin());

-- Legacy referrals/ambassador tables preserved safely for backwards compatibility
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
alter table public.referrals enable row level security;
drop policy if exists "referrals_select_own" on public.referrals;
create policy "referrals_select_own" on public.referrals
  for select using (referrer_user_id = auth.uid() or referred_user_id = auth.uid() or public.is_zando_admin());

-- 17. Ambassador accounts & applications (legacy support synced with type_compte)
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
    or user_id = auth.uid()
  );

create or replace function public.protect_ambassador_admin_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_zando_admin() then
    new.status := old.status;
    new.tier := old.tier;
    new.commission_per_shop_fcfa := old.commission_per_shop_fcfa;
    new.pro_revshare_percent := old.pro_revshare_percent;
    new.approved_at := old.approved_at;
    new.user_id := old.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_ambassador_admin_fields on public.ambassador_profiles;
create trigger trg_protect_ambassador_admin_fields
  before update on public.ambassador_profiles
  for each row execute function public.protect_ambassador_admin_fields();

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
alter table public.ambassador_payouts enable row level security;
drop policy if exists "payouts_select_own" on public.ambassador_payouts;
create policy "payouts_select_own" on public.ambassador_payouts
  for select using (ambassador_user_id = auth.uid() or public.is_zando_admin());

-- Backfill existing users without a referral_profile & upgrade old ZANDO-% placeholders to 6-char codes
insert into public.referral_profiles (user_id, referral_code, type_compte)
select u.id, public.generate_referral_code_6(), 'normal'
from auth.users u
where not exists (select 1 from public.referral_profiles rp where rp.user_id = u.id)
on conflict (user_id) do nothing;

update public.referral_profiles
set referral_code = public.generate_referral_code_6(),
    updated_at = now()
where referral_code like 'ZANDO-%';

-- Server-side helper: evaluate filleul activation & award +30 days (cap 10/month per parrain)
create or replace function public.evaluate_parrainage_for_user(p_filleul_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parrainage record;
  v_sales_count integer := 0;
  v_shop_id uuid;
  v_shop_name text;
  v_monthly_rewards integer := 0;
begin
  if p_filleul_id is null then
    return;
  end if;

  select * into v_parrainage
  from public.parrainages
  where filleul_id = p_filleul_id
  for update;

  if not found then
    return;
  end if;

  select s.id, s.name
  into v_shop_id, v_shop_name
  from public.shops s
  where s.owner_id = p_filleul_id
  order by s.created_at asc
  limit 1;

  select count(*)::integer into v_sales_count
  from public.sales sa
  join public.shops sh on sh.id = sa.shop_id
  where sh.owner_id = p_filleul_id
    and coalesce(sa.source, 'manual') <> 'demo';

  update public.parrainages
  set ventes_count = v_sales_count,
      filleul_shop_id = coalesce(v_shop_id, filleul_shop_id),
      filleul_nom = coalesce(nullif(trim(v_shop_name), ''), filleul_nom)
  where id = v_parrainage.id;

  -- Activate at 5 real sales if still 'inscrit'
  if v_parrainage.statut = 'inscrit' and v_sales_count >= 5 then
    select count(*)::integer into v_monthly_rewards
    from public.parrainages
    where parrain_id = v_parrainage.parrain_id
      and statut = 'récompensé'
      and date_activation >= date_trunc('month', now());

    if v_monthly_rewards < 10 then
      update public.parrainages
      set statut = 'récompensé',
          date_activation = coalesce(date_activation, now()),
          notifie_parrain = false
      where id = v_parrainage.id;

      -- Ensure referral_profiles exist for both and add +30 days to premium_jusqu_au
      insert into public.referral_profiles (user_id, referral_code, type_compte)
      values (v_parrainage.parrain_id, public.generate_referral_code_6(), 'normal')
      on conflict (user_id) do nothing;

      update public.referral_profiles
      set premium_jusqu_au = greatest(coalesce(premium_jusqu_au, now()), now()) + interval '30 days',
          pro_bonus_days = pro_bonus_days + 30,
          updated_at = now()
      where user_id = v_parrainage.parrain_id;

      insert into public.referral_profiles (user_id, referral_code, type_compte)
      values (p_filleul_id, public.generate_referral_code_6(), 'normal')
      on conflict (user_id) do nothing;

      update public.referral_profiles
      set premium_jusqu_au = greatest(coalesce(premium_jusqu_au, now()), now()) + interval '30 days',
          pro_bonus_days = pro_bonus_days + 30,
          updated_at = now()
      where user_id = p_filleul_id;
    else
      -- Monthly cap reached (10 rewards/month max for parrain) -> active without reward
      update public.parrainages
      set statut = 'actif',
          date_activation = coalesce(date_activation, now()),
          notifie_parrain = false
      where id = v_parrainage.id;
    end if;
  end if;
end;
$$;

-- Trigger on sales: automatically recompute filleul sales count & award 30 days at 5th sale
create or replace function public.trg_sales_sync_parrainage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop_id uuid := coalesce(new.shop_id, old.shop_id);
  v_owner_id uuid;
begin
  if v_shop_id is null then
    return coalesce(new, old);
  end if;

  select owner_id into v_owner_id
  from public.shops
  where id = v_shop_id;

  if v_owner_id is not null then
    perform public.evaluate_parrainage_for_user(v_owner_id);
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists on_sales_sync_parrainage on public.sales;
create trigger on_sales_sync_parrainage
  after insert or update or delete on public.sales
  for each row execute function public.trg_sales_sync_parrainage();

-- Trigger on shops: sync filleul shop name cleanly into parrainages
create or replace function public.trg_shops_sync_parrainage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.parrainages
  set filleul_shop_id = new.id,
      filleul_nom = coalesce(nullif(trim(new.name), ''), filleul_nom)
  where filleul_id = new.owner_id;
  return new;
end;
$$;

drop trigger if exists on_shops_sync_parrainage on public.shops;
create trigger on_shops_sync_parrainage
  after insert or update of name on public.shops
  for each row execute function public.trg_shops_sync_parrainage();

-- RPC: Ensure logged-in user has a 6-char referral_profile
create or replace function public.ensure_my_referral_profile()
returns public.referral_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.referral_profiles;
begin
  if v_uid is null then
    raise exception 'Connexion requise.';
  end if;

  select * into v_row from public.referral_profiles where user_id = v_uid;
  if not found then
    insert into public.referral_profiles (user_id, referral_code, type_compte)
    values (v_uid, public.generate_referral_code_6(), 'normal')
    on conflict (user_id) do nothing;
    select * into v_row from public.referral_profiles where user_id = v_uid;
  elsif v_row.referral_code like 'ZANDO-%' then
    update public.referral_profiles
    set referral_code = public.generate_referral_code_6(),
        updated_at = now()
    where user_id = v_uid
    returning * into v_row;
  end if;

  return v_row;
end;
$$;

grant execute on function public.ensure_my_referral_profile() to authenticated;

-- RPC: Validate code existence without exposing any PII
create or replace function public.validate_referral_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9_-]', '', 'g'));
  v_found_code text;
begin
  if char_length(v_code) < 3 or char_length(v_code) > 24 then
    return jsonb_build_object('valid', false);
  end if;

  select referral_code into v_found_code
  from public.referral_profiles
  where upper(referral_code) = v_code
  limit 1;

  if found then
    return jsonb_build_object('valid', true, 'code', v_found_code);
  end if;

  select custom_code into v_found_code
  from public.ambassador_profiles
  where upper(custom_code) = v_code and status = 'active'
  limit 1;

  if found then
    return jsonb_build_object('valid', true, 'code', v_found_code);
  end if;

  return jsonb_build_object('valid', false);
end;
$$;

grant execute on function public.validate_referral_code(text) to anon, authenticated;

-- RPC: Claim parrain once at inscription (blocks nonexistent code, self-referral, duplicates)
create or replace function public.claim_referral_code(
  p_code text,
  p_shop_id uuid default null,
  p_shop_name text default null,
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
  v_parrain_id uuid;
  v_canonical_code text;
  v_existing_parrain uuid;
  v_shop_id uuid := p_shop_id;
  v_shop_name text := nullif(trim(coalesce(p_shop_name, '')), '');
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  end if;

  if char_length(v_code) < 3 or char_length(v_code) > 24 then
    return jsonb_build_object('ok', false, 'error', 'Code de parrainage invalide.');
  end if;

  perform public.ensure_my_referral_profile();

  -- Block duplicate parrain (only defined once per account)
  select parrain_id into v_existing_parrain
  from public.parrainages
  where filleul_id = v_uid
  limit 1;

  if found then
    return jsonb_build_object(
      'ok', false,
      'already_claimed', true,
      'error', 'Un parrain est déjà enregistré pour ce compte.'
    );
  end if;

  select user_id, referral_code
  into v_parrain_id, v_canonical_code
  from public.referral_profiles
  where upper(referral_code) = v_code
  limit 1;

  if v_parrain_id is null then
    select user_id, custom_code
    into v_parrain_id, v_canonical_code
    from public.ambassador_profiles
    where upper(custom_code) = v_code and status = 'active'
    limit 1;
  end if;

  if v_parrain_id is null then
    return jsonb_build_object(
      'ok', false,
      'error', 'Ce code de parrainage n’existe pas. Vérifiez-le ou laissez le champ vide.'
    );
  end if;

  if v_parrain_id = v_uid then
    return jsonb_build_object(
      'ok', false,
      'error', 'Vous ne pouvez pas utiliser votre propre code de parrainage.'
    );
  end if;

  if v_shop_id is null or v_shop_name is null then
    select id, name into v_shop_id, v_shop_name
    from public.shops
    where owner_id = v_uid
    order by created_at asc
    limit 1;
  end if;

  insert into public.parrainages (
    parrain_id,
    filleul_id,
    filleul_shop_id,
    filleul_nom,
    code_utilise,
    statut,
    ventes_count
  ) values (
    v_parrain_id,
    v_uid,
    v_shop_id,
    coalesce(v_shop_name, 'Nouvelle boutique'),
    v_canonical_code,
    'inscrit',
    0
  );

  update public.referral_profiles
  set referred_by_code = coalesce(referred_by_code, v_canonical_code),
      referred_by_user_id = coalesce(referred_by_user_id, v_parrain_id),
      updated_at = now()
  where user_id = v_uid;

  perform public.evaluate_parrainage_for_user(v_uid);

  return jsonb_build_object(
    'ok', true,
    'code', v_canonical_code
  );
end;
$$;

grant execute on function public.claim_referral_code(text, uuid, text, text) to authenticated;

-- RPC: Strict no-PII state for the logged-in merchant
create or replace function public.get_my_referral_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.referral_profiles;
  v_parrainages jsonb;
  v_monthly_rewards integer := 0;
begin
  if v_uid is null then
    raise exception 'Connexion requise.';
  end if;

  v_profile := public.ensure_my_referral_profile();

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'filleul_nom', p.filleul_nom,
        'statut', p.statut,
        'ventes_count', p.ventes_count,
        'date_creation', p.date_creation,
        'date_activation', p.date_activation,
        'notifie_parrain', p.notifie_parrain
      )
      order by p.date_creation desc
    ),
    '[]'::jsonb
  )
  into v_parrainages
  from public.parrainages p
  where p.parrain_id = v_uid;

  select count(*)::integer into v_monthly_rewards
  from public.parrainages
  where parrain_id = v_uid
    and statut = 'récompensé'
    and date_activation >= date_trunc('month', now());

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'user_id', v_profile.user_id,
      'referral_code', v_profile.referral_code,
      'type_compte', v_profile.type_compte,
      'premium_jusqu_au', v_profile.premium_jusqu_au,
      'referred_by_code', v_profile.referred_by_code,
      'pro_bonus_days', v_profile.pro_bonus_days,
      'reward_balance_fcfa', v_profile.reward_balance_fcfa,
      'created_at', v_profile.created_at
    ),
    'parrainages', v_parrainages,
    'monthly_rewards_used', v_monthly_rewards,
    'is_admin', public.is_zando_admin()
  );
end;
$$;

grant execute on function public.get_my_referral_state() to authenticated;

-- RPC: Mark activation notifications as read by parrain
create or replace function public.mark_referral_notifications_seen()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  update public.parrainages
  set notifie_parrain = true
  where parrain_id = auth.uid()
    and statut in ('actif', 'récompensé')
    and notifie_parrain = false;
end;
$$;

grant execute on function public.mark_referral_notifications_seen() to authenticated;

-- RPC: Ambassador "Mes boutiques" (active = at least 10 sales, no personal PII)
create or replace function public.get_my_ambassador_shops()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_type text;
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'Connexion requise.';
  end if;

  select type_compte into v_type
  from public.referral_profiles
  where user_id = v_uid;

  if v_type is distinct from 'ambassadeur' and not public.is_zando_admin() then
    return jsonb_build_object('ok', false, 'error', 'Compte ambassadeur requis.', 'shops', '[]'::jsonb);
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'shop_name', p.filleul_nom,
        'ventes_count', p.ventes_count,
        'is_active_10', (p.ventes_count >= 10),
        'statut', p.statut,
        'date_creation', p.date_creation,
        'date_activation', p.date_activation
      )
      order by p.date_creation desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.parrainages p
  where p.parrain_id = v_uid;

  return jsonb_build_object('ok', true, 'shops', v_rows);
end;
$$;

grant execute on function public.get_my_ambassador_shops() to authenticated;

-- RPC: Admin weekly leaderboard + account list (restricted strictly to admin_emails)
create or replace function public.admin_get_ambassadors_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_week_start timestamptz := date_trunc('week', now());
  v_accounts jsonb;
begin
  if not public.is_zando_admin() then
    return jsonb_build_object('ok', false, 'error', 'Accès réservé à l’administrateur.');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', rp.user_id,
        'email', coalesce(u.email, ''),
        'shop_name', coalesce((
          select sh.name from public.shops sh
          where sh.owner_id = rp.user_id
          order by sh.created_at asc limit 1
        ), 'Sans boutique'),
        'referral_code', rp.referral_code,
        'type_compte', rp.type_compte,
        'total_inscribed', coalesce((
          select count(*)::integer from public.parrainages p where p.parrain_id = rp.user_id
        ), 0),
        'total_active_10', coalesce((
          select count(*)::integer from public.parrainages p
          where p.parrain_id = rp.user_id and p.ventes_count >= 10
        ), 0),
        'weekly_inscribed', coalesce((
          select count(*)::integer from public.parrainages p
          where p.parrain_id = rp.user_id and p.date_creation >= v_week_start
        ), 0),
        'weekly_active_10', coalesce((
          select count(*)::integer from public.parrainages p
          where p.parrain_id = rp.user_id
            and p.ventes_count >= 10
            and coalesce(p.date_activation, p.date_creation) >= v_week_start
        ), 0),
        'last_activity_at', coalesce((
          select max(coalesce(p.date_activation, p.date_creation))
          from public.parrainages p
          where p.parrain_id = rp.user_id
        ), rp.created_at)
      )
      order by
        (rp.type_compte = 'ambassadeur') desc,
        coalesce((
          select count(*)::integer from public.parrainages p
          where p.parrain_id = rp.user_id
            and p.ventes_count >= 10
            and coalesce(p.date_activation, p.date_creation) >= v_week_start
        ), 0) desc,
        rp.created_at desc
    ),
    '[]'::jsonb
  )
  into v_accounts
  from public.referral_profiles rp
  join auth.users u on u.id = rp.user_id;

  return jsonb_build_object(
    'ok', true,
    'week_start', v_week_start,
    'accounts', v_accounts
  );
end;
$$;

grant execute on function public.admin_get_ambassadors_dashboard() to authenticated;

-- RPC: Admin sets type_compte ('normal' | 'ambassadeur')
create or replace function public.admin_set_account_type(
  p_user_id uuid,
  p_type text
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
  if p_type not in ('normal', 'ambassadeur') then
    return jsonb_build_object('ok', false, 'error', 'Type de compte invalide.');
  end if;

  update public.referral_profiles
  set type_compte = p_type,
      updated_at = now()
  where user_id = p_user_id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_set_account_type(uuid, text) to authenticated;

create or replace function public.admin_set_account_type_by_email(
  p_email text,
  p_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  if not public.is_zando_admin() then
    return jsonb_build_object('ok', false, 'error', 'Accès administrateur requis.');
  end if;
  if p_type not in ('normal', 'ambassadeur') then
    return jsonb_build_object('ok', false, 'error', 'Type de compte invalide.');
  end if;

  select id into v_uid
  from auth.users
  where lower(email) = lower(trim(coalesce(p_email, '')))
  limit 1;

  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Aucun compte trouvé avec cet e-mail.');
  end if;

  insert into public.referral_profiles (user_id, referral_code, type_compte)
  values (v_uid, public.generate_referral_code_6(), p_type)
  on conflict (user_id) do update
    set type_compte = p_type,
        updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.admin_set_account_type_by_email(text, text) to authenticated;

-- 15. Security & Data Integrity Hardening (integer FCFA, anti-overpayment, account deletion)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chk_products_fcfa_int') then
    alter table public.products
      add constraint chk_products_fcfa_int
      check (buy_price = trunc(buy_price) and sell_price = trunc(sell_price)) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_sales_fcfa_int') then
    alter table public.sales
      add constraint chk_sales_fcfa_int
      check (
        unit_price = trunc(unit_price)
        and unit_cost = trunc(unit_cost)
        and total = trunc(total)
        and paid_amount = trunc(paid_amount)
        and paid_amount <= total
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_purchases_fcfa_int') then
    alter table public.purchases
      add constraint chk_purchases_fcfa_int
      check (unit_price = trunc(unit_price) and total = trunc(total)) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_expenses_fcfa_int') then
    alter table public.expenses
      add constraint chk_expenses_fcfa_int
      check (amount = trunc(amount)) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_debts_fcfa_bounds') then
    alter table public.debts
      add constraint chk_debts_fcfa_bounds
      check (
        original_amount = trunc(original_amount)
        and amount = trunc(amount)
        and amount <= original_amount
      ) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'chk_debt_payments_fcfa_int') then
    alter table public.debt_payments
      add constraint chk_debt_payments_fcfa_int
      check (amount = trunc(amount)) not valid;
  end if;
end $$;

create or replace function public.prevent_debt_overpayment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_original numeric;
  v_paid_already numeric;
begin
  select original_amount into v_original
  from public.debts
  where id = new.debt_id and shop_id = new.shop_id;

  if not found then
    return new;
  end if;

  select coalesce(sum(amount), 0) into v_paid_already
  from public.debt_payments
  where debt_id = new.debt_id and shop_id = new.shop_id and id <> new.id;

  if (v_paid_already + new.amount) > v_original then
    raise exception 'Paiement refusé : le montant dépasse la dette restante.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_debt_overpayment on public.debt_payments;
create trigger trg_prevent_debt_overpayment
  before insert or update on public.debt_payments
  for each row execute function public.prevent_debt_overpayment();

-- Self-service data deletion RPC (called strictly by the authenticated owner)
create or replace function public.delete_my_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentification requise.';
  end if;

  delete from public.subscription_payments where user_id = v_uid;
  delete from public.ai_quota_usage where user_id = v_uid;
  delete from public.subscription_profiles where user_id = v_uid;
  delete from public.parrainages where parrain_id = v_uid or filleul_id = v_uid;
  delete from public.ambassador_payouts where ambassador_user_id = v_uid;
  delete from public.ambassador_profiles where user_id = v_uid;
  delete from public.referral_profiles where user_id = v_uid;
  delete from public.user_onboarding where user_id = v_uid;
  delete from public.ai_usage_logs where user_id = v_uid;
  delete from public.shop_members where user_id = v_uid;
  delete from public.shops where owner_id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.delete_my_data() from public;
grant execute on function public.delete_my_data() to authenticated;

-- ============================================================================
-- 16. Subscriptions (Gratuit / Plus / Pro), Pioneers, Atomic Quota & Airtel Money
-- ============================================================================

create table if not exists public.app_billing_config (
  id integer primary key check (id = 1),
  free_limit_effective_at timestamptz not null default '2027-01-22T00:00:00Z',
  airtel_money_number text not null default '+227 88 27 00 88',
  support_whatsapp_number text not null default '+227 88 27 00 88, +261 32 62 036 21',
  pioneer_cap integer not null default 100,
  updated_at timestamptz not null default now()
);

insert into public.app_billing_config (id, free_limit_effective_at, airtel_money_number, support_whatsapp_number, pioneer_cap)
values (1, '2027-01-22T00:00:00Z', '+227 88 27 00 88', '+227 88 27 00 88, +261 32 62 036 21', 100)
on conflict (id) do nothing;

alter table public.app_billing_config enable row level security;
drop policy if exists "billing_config_select_auth" on public.app_billing_config;
create policy "billing_config_select_auth" on public.app_billing_config
  for select to authenticated, anon using (true);

create sequence if not exists public.zando_pioneer_seq start 1 increment 1 minvalue 1;

create table if not exists public.subscription_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'plus', 'pro')),
  plan_expires_at timestamptz,
  is_pioneer boolean not null default false,
  pioneer_number integer unique,
  reference_code text not null unique,
  referral_days_applied integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscription_profiles enable row level security;
-- Read-only for the owner. Zero client INSERT/UPDATE/DELETE policies!
drop policy if exists "sub_profiles_select_own" on public.subscription_profiles;
create policy "sub_profiles_select_own" on public.subscription_profiles
  for select using (user_id = auth.uid());

create table if not exists public.ai_quota_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  period_key text not null, -- YYYY-MM (UTC)
  used_count integer not null default 0 check (used_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_key)
);

alter table public.ai_quota_usage enable row level security;
-- Read-only for the owner. Only server/SECURITY DEFINER RPCs can increment.
drop policy if exists "ai_quota_select_own" on public.ai_quota_usage;
create policy "ai_quota_select_own" on public.ai_quota_usage
  for select using (user_id = auth.uid());

create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null default '',
  shop_name text not null default '',
  reference_code text not null,
  plan text not null check (plan in ('plus', 'pro')),
  billing_period text not null check (billing_period in ('monthly', 'annual')),
  amount_fcfa integer not null check (amount_fcfa > 0),
  is_pioneer_price boolean not null default false,
  transaction_id text not null,
  transaction_id_norm text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_sub_payments_user on public.subscription_payments(user_id, created_at desc);
create index if not exists idx_sub_payments_status on public.subscription_payments(status, created_at desc);

alter table public.subscription_payments enable row level security;
drop policy if exists "sub_payments_select_own" on public.subscription_payments;
create policy "sub_payments_select_own" on public.subscription_payments
  for select using (user_id = auth.uid() or public.is_zando_admin());
-- Zero client INSERT/UPDATE/DELETE policies! Use submit_airtel_payment & admin_review_payment RPCs.

-- Helper: unique Zando payment reference (ZDO-XXXXXX)
create or replace function public.generate_zando_reference()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref text;
  v_exists boolean;
begin
  loop
    v_ref := 'ZDO-' || public.generate_referral_code_6();
    select exists(
      select 1 from public.subscription_profiles where reference_code = v_ref
    ) into v_exists;
    exit when not v_exists;
  end loop;
  return v_ref;
end;
$$;

-- Helper: compute server-side exact FCFA price
create or replace function public.compute_plan_price_fcfa(
  p_plan text,
  p_period text,
  p_is_pioneer boolean
)
returns integer
language sql
immutable
as $$
  select case
    when p_plan = 'plus' and p_period = 'monthly' then case when p_is_pioneer then 700 else 1000 end
    when p_plan = 'plus' and p_period = 'annual'  then case when p_is_pioneer then 7000 else 10000 end
    when p_plan = 'pro'  and p_period = 'monthly' then case when p_is_pioneer then 1750 else 2500 end
    when p_plan = 'pro'  and p_period = 'annual'  then case when p_is_pioneer then 17500 else 25000 end
    else 0
  end;
$$;

-- Helper: ensure subscription profile exists (atomically assigns pioneer rank <= 100 with 180d Plus)
create or replace function public.ensure_subscription_profile(p_user_id uuid)
returns public.subscription_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.subscription_profiles;
  v_rank integer;
  v_cap integer;
  v_ref_bonus integer;
  v_expires timestamptz;
  v_plan text;
begin
  if p_user_id is null then
    raise exception 'Utilisateur requis.';
  end if;

  select * into v_row from public.subscription_profiles where user_id = p_user_id;
  if found then
    return v_row;
  end if;

  -- Serialize pioneer allocation across concurrent signups
  perform pg_advisory_xact_lock(90210100);

  select * into v_row from public.subscription_profiles where user_id = p_user_id;
  if found then
    return v_row;
  end if;

  select pioneer_cap into v_cap from public.app_billing_config where id = 1;
  v_cap := coalesce(v_cap, 100);

  select count(*)::integer into v_rank
  from public.subscription_profiles
  where is_pioneer = true;

  select coalesce(pro_bonus_days, 0) into v_ref_bonus
  from public.referral_profiles
  where user_id = p_user_id;
  v_ref_bonus := coalesce(v_ref_bonus, 0);

  if v_rank < v_cap then
    v_rank := v_rank + 1;
    v_plan := 'plus';
    v_expires := now() + interval '180 days' + make_interval(days => v_ref_bonus);

    insert into public.subscription_profiles (
      user_id, plan, plan_expires_at, is_pioneer, pioneer_number, reference_code, referral_days_applied
    )
    values (
      p_user_id, v_plan, v_expires, true, v_rank, public.generate_zando_reference(), v_ref_bonus
    )
    returning * into v_row;
  else
    if v_ref_bonus > 0 then
      v_plan := 'plus';
      v_expires := now() + make_interval(days => v_ref_bonus);
    else
      v_plan := 'free';
      v_expires := null;
    end if;

    insert into public.subscription_profiles (
      user_id, plan, plan_expires_at, is_pioneer, pioneer_number, reference_code, referral_days_applied
    )
    values (
      p_user_id, v_plan, v_expires, false, null, public.generate_zando_reference(), v_ref_bonus
    )
    returning * into v_row;
  end if;

  return v_row;
end;
$$;

-- Trigger: automatically stack referral bonus days (+30j par filleul actif) onto subscription expiry
create or replace function public.stack_referral_bonus_on_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delta integer;
  v_sub public.subscription_profiles;
begin
  v_delta := greatest(0, coalesce(new.pro_bonus_days, 0) - coalesce(old.pro_bonus_days, 0));
  if v_delta <= 0 then
    return new;
  end if;

  v_sub := public.ensure_subscription_profile(new.user_id);

  update public.subscription_profiles
  set plan = case when plan = 'free' then 'plus' else plan end,
      plan_expires_at = greatest(coalesce(plan_expires_at, now()), now()) + make_interval(days => v_delta),
      referral_days_applied = greatest(referral_days_applied, coalesce(new.pro_bonus_days, 0)),
      updated_at = now()
  where user_id = new.user_id;

  return new;
end;
$$;

drop trigger if exists trg_stack_referral_bonus_on_subscription on public.referral_profiles;
create trigger trg_stack_referral_bonus_on_subscription
  after update of pro_bonus_days on public.referral_profiles
  for each row execute function public.stack_referral_bonus_on_subscription();

-- Helper: sync referral_days_applied if bonus was accrued before trigger existed
create or replace function public.sync_referral_days_to_subscription(p_user_id uuid)
returns public.subscription_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub public.subscription_profiles;
  v_bonus integer;
  v_diff integer;
begin
  v_sub := public.ensure_subscription_profile(p_user_id);
  select coalesce(pro_bonus_days, 0) into v_bonus
  from public.referral_profiles where user_id = p_user_id;
  v_bonus := coalesce(v_bonus, 0);
  v_diff := v_bonus - coalesce(v_sub.referral_days_applied, 0);

  if v_diff > 0 then
    update public.subscription_profiles
    set plan = case when plan = 'free' then 'plus' else plan end,
        plan_expires_at = greatest(coalesce(plan_expires_at, now()), now()) + make_interval(days => v_diff),
        referral_days_applied = v_bonus,
        updated_at = now()
    where user_id = p_user_id
    returning * into v_sub;
  end if;

  return v_sub;
end;
$$;

-- RPC: Read current authenticated user's effective subscription, quota, transition date & pending payment
create or replace function public.get_my_subscription_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.subscription_profiles;
  v_cfg public.app_billing_config;
  v_period_key text := to_char(now() at time zone 'UTC', 'YYYY-MM');
  v_used integer := 0;
  v_effective_plan text;
  v_expired boolean := false;
  v_limit integer;
  v_enforced boolean;
  v_pending jsonb;
  v_bonus integer := 0;
  v_shop_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Authentification requise.';
  end if;

  v_sub := public.sync_referral_days_to_subscription(v_uid);
  select * into v_cfg from public.app_billing_config where id = 1;
  select coalesce(used_count, 0) into v_used
  from public.ai_quota_usage
  where user_id = v_uid and period_key = v_period_key;
  v_used := coalesce(v_used, 0);

  select coalesce(pro_bonus_days, 0) into v_bonus
  from public.referral_profiles where user_id = v_uid;

  select count(*)::integer into v_shop_count
  from public.shops where owner_id = v_uid;

  if v_sub.plan in ('plus', 'pro') and v_sub.plan_expires_at is not null and v_sub.plan_expires_at < now() then
    v_effective_plan := 'free';
    v_expired := true;
  elsif v_sub.plan in ('plus', 'pro') then
    v_effective_plan := v_sub.plan;
  else
    v_effective_plan := 'free';
  end if;

  v_limit := case when v_effective_plan = 'free' then 30 else 1500 end;
  v_enforced := now() >= coalesce(v_cfg.free_limit_effective_at, '2027-01-22T00:00:00Z'::timestamptz);

  select to_jsonb(p.*) into v_pending
  from (
    select id, plan, billing_period, amount_fcfa, transaction_id, status, admin_note, created_at
    from public.subscription_payments
    where user_id = v_uid
    order by created_at desc
    limit 1
  ) p;

  return jsonb_build_object(
    'plan', v_effective_plan,
    'stored_plan', v_sub.plan,
    'expired', v_expired,
    'plan_expires_at', v_sub.plan_expires_at,
    'is_pioneer', v_sub.is_pioneer,
    'pioneer_number', v_sub.pioneer_number,
    'reference_code', v_sub.reference_code,
    'referral_bonus_days', coalesce(v_bonus, 0),
    'shop_count', coalesce(v_shop_count, 0),
    'quota', jsonb_build_object(
      'period_key', v_period_key,
      'used', v_used,
      'limit', v_limit,
      'enforced', v_enforced
    ),
    'config', jsonb_build_object(
      'free_limit_effective_at', coalesce(v_cfg.free_limit_effective_at, '2027-01-22T00:00:00Z'::timestamptz),
      'airtel_money_number', coalesce(nullif(v_cfg.airtel_money_number, '[TON NUMÉRO]'), '+227 88 27 00 88'),
      'support_whatsapp_number', coalesce(nullif(v_cfg.support_whatsapp_number, ''), '+227 88 27 00 88, +261 32 62 036 21')
    ),
    'latest_payment', v_pending,
    'is_admin', public.is_zando_admin()
  );
end;
$$;

revoke all on function public.get_my_subscription_status() from public;
grant execute on function public.get_my_subscription_status() to authenticated;

-- RPC: Atomically consume 1 AI quota unit (safe under concurrent requests!)
create or replace function public.consume_ai_quota()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.subscription_profiles;
  v_cfg public.app_billing_config;
  v_period_key text := to_char(now() at time zone 'UTC', 'YYYY-MM');
  v_effective_plan text;
  v_limit integer;
  v_enforced boolean;
  v_used integer;
begin
  if v_uid is null then
    raise exception 'Authentification requise.';
  end if;

  v_sub := public.sync_referral_days_to_subscription(v_uid);
  select * into v_cfg from public.app_billing_config where id = 1;

  if v_sub.plan in ('plus', 'pro') and (v_sub.plan_expires_at is null or v_sub.plan_expires_at >= now()) then
    v_effective_plan := v_sub.plan;
  else
    v_effective_plan := 'free';
  end if;

  v_limit := case when v_effective_plan = 'free' then 30 else 1500 end;
  v_enforced := now() >= coalesce(v_cfg.free_limit_effective_at, '2027-01-22T00:00:00Z'::timestamptz);

  -- Ensure counter row exists
  insert into public.ai_quota_usage (user_id, period_key, used_count)
  values (v_uid, v_period_key, 0)
  on conflict (user_id, period_key) do nothing;

  if v_effective_plan = 'free' and v_enforced then
    -- Atomic guarded increment: cannot exceed 30 even under parallel bursts
    update public.ai_quota_usage
    set used_count = used_count + 1,
        updated_at = now()
    where user_id = v_uid
      and period_key = v_period_key
      and used_count < v_limit
    returning used_count into v_used;

    if not found then
      select used_count into v_used
      from public.ai_quota_usage
      where user_id = v_uid and period_key = v_period_key;

      return jsonb_build_object(
        'allowed', false,
        'plan', v_effective_plan,
        'used', coalesce(v_used, v_limit),
        'limit', v_limit,
        'enforced', true,
        'period_key', v_period_key
      );
    end if;
  elsif v_effective_plan <> 'free' then
    -- Paid fair-use ceiling (1 500/month)
    update public.ai_quota_usage
    set used_count = used_count + 1,
        updated_at = now()
    where user_id = v_uid
      and period_key = v_period_key
      and used_count < v_limit
    returning used_count into v_used;

    if not found then
      select used_count into v_used
      from public.ai_quota_usage
      where user_id = v_uid and period_key = v_period_key;

      return jsonb_build_object(
        'allowed', false,
        'plan', v_effective_plan,
        'used', coalesce(v_used, v_limit),
        'limit', v_limit,
        'enforced', true,
        'period_key', v_period_key
      );
    end if;
  else
    -- Transition period (before free_limit_effective_at): still count accurately!
    update public.ai_quota_usage
    set used_count = used_count + 1,
        updated_at = now()
    where user_id = v_uid
      and period_key = v_period_key
    returning used_count into v_used;
  end if;

  return jsonb_build_object(
    'allowed', true,
    'plan', v_effective_plan,
    'used', v_used,
    'limit', v_limit,
    'enforced', v_enforced,
    'period_key', v_period_key
  );
end;
$$;

revoke all on function public.consume_ai_quota() from public;
grant execute on function public.consume_ai_quota() to authenticated;

-- RPC: Refund 1 AI quota unit when upstream AI completely fails (502/503)
create or replace function public.refund_ai_quota(p_period_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  update public.ai_quota_usage
  set used_count = greatest(0, used_count - 1),
      updated_at = now()
  where user_id = v_uid and period_key = p_period_key;
end;
$$;

revoke all on function public.refund_ai_quota(text) from public;
grant execute on function public.refund_ai_quota(text) to authenticated;

-- RPC: Submit Airtel Money manual payment proof (server recomputes exact FCFA & enforces single-use tx ID)
create or replace function public.submit_airtel_payment(
  p_plan text,
  p_billing_period text,
  p_transaction_id text,
  p_shop_name text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := '';
  v_sub public.subscription_profiles;
  v_amount integer;
  v_tx_clean text;
  v_tx_norm text;
  v_payment public.subscription_payments;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  end if;

  if p_plan not in ('plus', 'pro') then
    return jsonb_build_object('ok', false, 'error', 'Offre invalide.');
  end if;

  if p_billing_period not in ('monthly', 'annual') then
    return jsonb_build_object('ok', false, 'error', 'Durée invalide.');
  end if;

  v_tx_clean := trim(coalesce(p_transaction_id, ''));
  v_tx_norm := upper(regexp_replace(v_tx_clean, '\s+', '', 'g'));

  if length(v_tx_norm) < 6 or length(v_tx_norm) > 64 or v_tx_norm !~ '^[A-Z0-9._-]+$' then
    return jsonb_build_object('ok', false, 'error', 'ID de transaction Airtel Money invalide (6 à 64 caractères).');
  end if;

  if exists (select 1 from public.subscription_payments where transaction_id_norm = v_tx_norm) then
    return jsonb_build_object('ok', false, 'error', 'Cet ID de transaction a déjà été utilisé. Vérifie ton reçu Airtel Money.');
  end if;

  v_sub := public.ensure_subscription_profile(v_uid);
  v_amount := public.compute_plan_price_fcfa(p_plan, p_billing_period, v_sub.is_pioneer);

  select coalesce(email, '') into v_email from auth.users where id = v_uid;

  insert into public.subscription_payments (
    user_id, user_email, shop_name, reference_code,
    plan, billing_period, amount_fcfa, is_pioneer_price,
    transaction_id, transaction_id_norm, status
  )
  values (
    v_uid, v_email, left(trim(coalesce(p_shop_name, '')), 120), v_sub.reference_code,
    p_plan, p_billing_period, v_amount, v_sub.is_pioneer,
    v_tx_clean, v_tx_norm, 'pending'
  )
  returning * into v_payment;

  return jsonb_build_object(
    'ok', true,
    'payment', jsonb_build_object(
      'id', v_payment.id,
      'plan', v_payment.plan,
      'billing_period', v_payment.billing_period,
      'amount_fcfa', v_payment.amount_fcfa,
      'reference_code', v_payment.reference_code,
      'transaction_id', v_payment.transaction_id,
      'status', v_payment.status,
      'created_at', v_payment.created_at
    )
  );
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Cet ID de transaction a déjà été utilisé. Vérifie ton reçu Airtel Money.');
end;
$$;

revoke all on function public.submit_airtel_payment(text, text, text, text) from public;
grant execute on function public.submit_airtel_payment(text, text, text, text) to authenticated;

-- RPC: Admin list payments & subscription summary
create or replace function public.admin_list_subscription_payments()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payments jsonb;
  v_stats jsonb;
begin
  if not public.is_zando_admin() then
    return jsonb_build_object('ok', false, 'error', 'Accès réservé à l’administrateur Zando.');
  end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.sort_order asc, t.created_at desc), '[]'::jsonb)
  into v_payments
  from (
    select
      p.id, p.user_id, p.user_email, p.shop_name, p.reference_code,
      p.plan, p.billing_period, p.amount_fcfa, p.is_pioneer_price,
      p.transaction_id, p.status, p.admin_note, p.reviewed_at, p.created_at,
      case p.status when 'pending' then 0 when 'approved' then 1 else 2 end as sort_order
    from public.subscription_payments p
    limit 300
  ) t;

  select jsonb_build_object(
    'pending_count', (select count(*)::integer from public.subscription_payments where status = 'pending'),
    'plus_active', (select count(*)::integer from public.subscription_profiles where plan = 'plus' and (plan_expires_at is null or plan_expires_at >= now())),
    'pro_active', (select count(*)::integer from public.subscription_profiles where plan = 'pro' and (plan_expires_at is null or plan_expires_at >= now())),
    'pioneers_count', (select count(*)::integer from public.subscription_profiles where is_pioneer = true),
    'pioneer_cap', (select coalesce(pioneer_cap, 100) from public.app_billing_config where id = 1)
  ) into v_stats;

  return jsonb_build_object('ok', true, 'payments', v_payments, 'stats', v_stats);
end;
$$;

revoke all on function public.admin_list_subscription_payments() from public;
grant execute on function public.admin_list_subscription_payments() to authenticated;

-- RPC: Admin approve (+30d / +365d) or reject payment (rejected tx ID remains blocked forever!)
create or replace function public.admin_review_subscription_payment(
  p_payment_id uuid,
  p_decision text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_payment public.subscription_payments;
  v_sub public.subscription_profiles;
  v_days integer;
  v_new_expiry timestamptz;
  v_new_plan text;
begin
  if not public.is_zando_admin() then
    return jsonb_build_object('ok', false, 'error', 'Accès réservé à l’administrateur Zando.');
  end if;

  if p_decision not in ('approved', 'rejected') then
    return jsonb_build_object('ok', false, 'error', 'Décision invalide.');
  end if;

  select * into v_payment
  from public.subscription_payments
  where id = p_payment_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Paiement introuvable.');
  end if;

  if v_payment.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'Ce paiement a déjà été traité.');
  end if;

  if p_decision = 'rejected' then
    update public.subscription_payments
    set status = 'rejected',
        admin_note = left(trim(coalesce(p_note, '')), 300),
        reviewed_by = v_admin,
        reviewed_at = now()
    where id = p_payment_id;

    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;

  v_sub := public.ensure_subscription_profile(v_payment.user_id);
  v_days := case when v_payment.billing_period = 'annual' then 365 else 30 end;
  v_new_expiry := greatest(coalesce(v_sub.plan_expires_at, now()), now()) + make_interval(days => v_days);
  v_new_plan := case
    when v_sub.plan = 'pro' and (v_sub.plan_expires_at is null or v_sub.plan_expires_at >= now()) and v_payment.plan = 'plus' then 'pro'
    else v_payment.plan
  end;

  update public.subscription_profiles
  set plan = v_new_plan,
      plan_expires_at = v_new_expiry,
      updated_at = now()
  where user_id = v_payment.user_id;

  update public.subscription_payments
  set status = 'approved',
      admin_note = left(trim(coalesce(p_note, '')), 300),
      reviewed_by = v_admin,
      reviewed_at = now()
  where id = p_payment_id;

  return jsonb_build_object(
    'ok', true,
    'status', 'approved',
    'plan', v_new_plan,
    'plan_expires_at', v_new_expiry
  );
end;
$$;

revoke all on function public.admin_review_subscription_payment(uuid, text, text) from public;
grant execute on function public.admin_review_subscription_payment(uuid, text, text) to authenticated;

-- RPC: Pro employee management (up to 3 employee accounts per shop)
create or replace function public.list_shop_employees(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_members jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  end if;
  if not exists (select 1 from public.shops where id = p_shop_id and owner_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'Seul le propriétaire de la boutique peut gérer l’équipe.');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', m.user_id,
    'email', coalesce(u.email, ''),
    'role', m.role,
    'created_at', m.created_at
  ) order by m.created_at asc), '[]'::jsonb)
  into v_members
  from public.shop_members m
  left join auth.users u on u.id = m.user_id
  where m.shop_id = p_shop_id and m.role <> 'owner';

  return jsonb_build_object('ok', true, 'employees', v_members);
end;
$$;

revoke all on function public.list_shop_employees(uuid) from public;
grant execute on function public.list_shop_employees(uuid) to authenticated;

create or replace function public.add_shop_employee_by_email(p_shop_id uuid, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.subscription_profiles;
  v_target_uid uuid;
  v_emp_count integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  end if;
  if not exists (select 1 from public.shops where id = p_shop_id and owner_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'Seul le propriétaire peut ajouter un employé.');
  end if;

  v_sub := public.ensure_subscription_profile(v_uid);
  if not (v_sub.plan = 'pro' and (v_sub.plan_expires_at is null or v_sub.plan_expires_at >= now())) then
    return jsonb_build_object('ok', false, 'error', 'Les comptes employés sont réservés à l’offre Pro.');
  end if;

  select count(*)::integer into v_emp_count
  from public.shop_members
  where shop_id = p_shop_id and role <> 'owner';

  if v_emp_count >= 3 then
    return jsonb_build_object('ok', false, 'error', 'Limite atteinte : 3 employés maximum par boutique sur Pro.');
  end if;

  select id into v_target_uid
  from auth.users
  where lower(email) = lower(trim(coalesce(p_email, '')))
  limit 1;

  if v_target_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Aucun compte Zando trouvé avec cet e-mail. Demande à ton employé de créer un compte d’abord.');
  end if;

  if v_target_uid = v_uid then
    return jsonb_build_object('ok', false, 'error', 'Tu es déjà propriétaire de cette boutique.');
  end if;

  insert into public.shop_members (shop_id, user_id, role)
  values (p_shop_id, v_target_uid, 'staff')
  on conflict (shop_id, user_id) do nothing;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.add_shop_employee_by_email(uuid, text) from public;
grant execute on function public.add_shop_employee_by_email(uuid, text) to authenticated;

create or replace function public.remove_shop_employee(p_shop_id uuid, p_employee_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Connexion requise.');
  end if;
  if not exists (select 1 from public.shops where id = p_shop_id and owner_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'Seul le propriétaire peut retirer un employé.');
  end if;

  delete from public.shop_members
  where shop_id = p_shop_id and user_id = p_employee_user_id and role <> 'owner';

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.remove_shop_employee(uuid, uuid) from public;
grant execute on function public.remove_shop_employee(uuid, uuid) to authenticated;

