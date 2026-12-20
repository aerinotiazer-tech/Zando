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
create policy "shops_select_member" on public.shops for select using (public.is_shop_member(id));
drop policy if exists "shops_insert_owner" on public.shops;
create policy "shops_insert_owner" on public.shops for insert with check (owner_id = auth.uid());
drop policy if exists "shops_update_owner" on public.shops;
create policy "shops_update_owner" on public.shops for update using (owner_id = auth.uid());
drop policy if exists "shops_delete_owner" on public.shops;
create policy "shops_delete_owner" on public.shops for delete using (owner_id = auth.uid());

drop policy if exists "members_select" on public.shop_members;
create policy "members_select" on public.shop_members for select using (public.is_shop_member(shop_id));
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
create policy "onboarding_self_update" on public.user_onboarding for update using (user_id = auth.uid());

-- Optional profile columns on shops (safe to run on existing databases)
alter table public.shops add column if not exists business_type text;
alter table public.shops add column if not exists acquisition_source text;
alter table public.shops add column if not exists shop_size text;

