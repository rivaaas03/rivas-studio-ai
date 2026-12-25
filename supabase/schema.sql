-- Rivas Studio AI — Supabase Auth & Credits Schema
-- Run this script inside the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).

-- 1. Extensions
create extension if not exists pgcrypto;

-- 2. Tables
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  -- Default balance for newly registered users (change to e.g. 5 to grant starter credits)
  credits_balance integer not null default 0 check (credits_balance >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_credit_transactions_user_created
  on public.credit_transactions (user_id, created_at desc);

-- 3. Automatic updated_at trigger on profiles
create or replace function public.handle_profiles_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_profiles_updated_at();

-- 4. Auto-create profile row when a new user signs up in Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, credits_balance)
  values (new.id, new.email, 0)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Row Level Security (RLS)
-- Users can ONLY read their own balance and transaction history.
-- Clients (anon / authenticated) can NEVER insert, update, or delete credits.
alter table public.profiles enable row level security;
alter table public.credit_transactions enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can read own credit transactions" on public.credit_transactions;
create policy "Users can read own credit transactions"
  on public.credit_transactions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Explicitly ensure no write privileges for anon/authenticated on credit tables
revoke insert, update, delete on public.profiles from anon, authenticated;
revoke insert, update, delete on public.credit_transactions from anon, authenticated;

-- 6. Atomic server-only credit deduction RPC
-- Called exclusively via SUPABASE_SERVICE_ROLE_KEY inside /api/ai-skin-retouch & /api/ai-generative-fill
create or replace function public.deduct_credits(
  p_user_id uuid,
  p_amount integer,
  p_action text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
  v_new_balance integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;

  if p_user_id is null then
    raise exception 'INVALID_USER';
  end if;

  -- Row-level lock prevents concurrent double-spending
  select credits_balance
    into v_balance
    from public.profiles
   where id = p_user_id
   for update;

  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  if v_balance < p_amount then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  update public.profiles
     set credits_balance = credits_balance - p_amount,
         updated_at = now()
   where id = p_user_id
   returning credits_balance into v_new_balance;

  insert into public.credit_transactions (user_id, amount, action)
  values (p_user_id, -p_amount, coalesce(nullif(trim(p_action), ''), 'ai-action'));

  return v_new_balance;
end;
$$;

revoke all on function public.deduct_credits(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.deduct_credits(uuid, integer, text) to service_role;

-- 7. Optional server-only helper to grant credits (for admin / future payment webhooks)
create or replace function public.grant_credits(
  p_user_id uuid,
  p_amount integer,
  p_action text default 'topup'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_balance integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;

  update public.profiles
     set credits_balance = credits_balance + p_amount,
         updated_at = now()
   where id = p_user_id
   returning credits_balance into v_new_balance;

  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  insert into public.credit_transactions (user_id, amount, action)
  values (p_user_id, p_amount, coalesce(nullif(trim(p_action), ''), 'topup'));

  return v_new_balance;
end;
$$;

revoke all on function public.grant_credits(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.grant_credits(uuid, integer, text) to service_role;

-- Example manual top-up from SQL Editor:
-- select public.grant_credits('YOUR-USER-UUID', 25, 'manual-grant');
