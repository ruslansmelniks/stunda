create extension if not exists pgcrypto;

create table if not exists public.workspace_users (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.client_accounts (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  category text not null check (category in ('consultancy', 'direct', 'personal')),
  color text,
  billable_default boolean not null default true,
  default_rate numeric(10, 2),
  created_at timestamptz not null default now()
);

create table if not exists public.engagements (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null references public.client_accounts (id) on delete cascade,
  name text not null,
  notes text not null default '',
  default_rate numeric(10, 2),
  created_at timestamptz not null default now()
);

create table if not exists public.work_items (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  engagement_id uuid not null references public.engagements (id) on delete cascade,
  name text not null,
  description text not null default '',
  billable boolean not null default true,
  default_rate numeric(10, 2),
  created_at timestamptz not null default now()
);

create table if not exists public.time_entries (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  work_item_id uuid not null references public.work_items (id) on delete cascade,
  description text not null default '',
  notes text not null default '',
  start_at timestamptz not null,
  end_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes > 0),
  billable boolean not null default true,
  source text not null check (source in ('timer', 'manual')),
  created_at timestamptz not null default now()
);

create table if not exists public.active_timers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  work_item_id uuid not null references public.work_items (id) on delete cascade,
  description text not null default '',
  notes text not null default '',
  started_at timestamptz not null,
  paused_at timestamptz,
  paused_duration_ms bigint not null default 0,
  status text not null check (status in ('running', 'paused')),
  billable boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.workspace_users enable row level security;
alter table public.client_accounts enable row level security;
alter table public.engagements enable row level security;
alter table public.work_items enable row level security;
alter table public.time_entries enable row level security;
alter table public.active_timers enable row level security;

create policy "workspace_users_owner_access"
on public.workspace_users
for all
using (auth.uid() = id)
with check (auth.uid() = id);

create policy "client_accounts_owner_access"
on public.client_accounts
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "engagements_owner_access"
on public.engagements
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "work_items_owner_access"
on public.work_items
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "time_entries_owner_access"
on public.time_entries
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "active_timers_owner_access"
on public.active_timers
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
