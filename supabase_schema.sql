-- Run this in your Supabase Dashboard -> SQL Editor to enable Auth, Cloud Sync, Daily Quota Guard & Pro Subscriptions

-- 1. User profiles & subscription entitlement
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  subscription_tier text not null default 'free',
  subscription_status text not null default 'inactive',
  subscription_product_id text,
  subscription_expires_at timestamptz,
  revenuecat_customer_id text,
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists subscription_tier text not null default 'free';
alter table public.profiles add column if not exists subscription_status text not null default 'inactive';
alter table public.profiles add column if not exists subscription_product_id text;
alter table public.profiles add column if not exists subscription_expires_at timestamptz;
alter table public.profiles add column if not exists revenuecat_customer_id text;

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can upsert own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 2. Practice sessions (Progress Dashboard history across devices)
create table if not exists public.practice_sessions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  ts timestamptz not null,
  date_key text not null,
  mode text not null,
  label text not null,
  band numeric(3,1),
  overall integer not null default 0,
  wpm integer,
  filler_count integer not null default 0,
  word_count integer not null default 0,
  pillars jsonb,
  verdict text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_practice_sessions_user_ts
  on public.practice_sessions (user_id, ts desc);

alter table public.practice_sessions enable row level security;

create policy "Users manage own practice sessions"
  on public.practice_sessions for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 3. Cross-session shared memory + per-avatar memory
create table if not exists public.learner_memories (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null, -- '__shared__' or avatar_id (e.g. 'sarah-coach')
  notes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, scope)
);

alter table public.learner_memories enable row level security;

create policy "Users manage own learner memories"
  on public.learner_memories for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 4. Server-enforced daily quota tracker (accessed via service_role RPC)
create table if not exists public.daily_quotas (
  subject_key text not null,
  day_key date not null,
  used_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (subject_key, day_key)
);

alter table public.daily_quotas enable row level security;

create or replace function public.consume_daily_quota(
  p_subject text,
  p_day date,
  p_limit integer
)
returns table (allowed boolean, used_count integer, remaining integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_used integer;
begin
  insert into public.daily_quotas (subject_key, day_key, used_count, updated_at)
  values (p_subject, p_day, 0, now())
  on conflict (subject_key, day_key) do nothing;

  select dq.used_count into v_used
  from public.daily_quotas dq
  where dq.subject_key = p_subject and dq.day_key = p_day
  for update;

  if v_used >= p_limit then
    return query select false, v_used, 0;
  else
    update public.daily_quotas
    set used_count = v_used + 1, updated_at = now()
    where subject_key = p_subject and day_key = p_day;
    return query select true, v_used + 1, greatest(0, p_limit - (v_used + 1));
  end if;
end;
$$;

revoke all on function public.consume_daily_quota(text, date, integer) from public, anon, authenticated;
grant execute on function public.consume_daily_quota(text, date, integer) to service_role;

-- 5. RevenueCat webhook audit trail (service_role only)
create table if not exists public.subscription_events (
  id text primary key,
  user_id text not null,
  event_type text not null,
  product_id text,
  store text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.subscription_events enable row level security;
