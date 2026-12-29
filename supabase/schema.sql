-- chesspuppy database setup. Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again.

-- One row per user per site ('main' or 'test'), so the test site can't touch real progress.
create table if not exists public.user_data (
  user_id uuid not null references auth.users (id) on delete cascade,
  site text not null check (site in ('main', 'test')),
  progress jsonb not null default '{}'::jsonb,   -- { "<moves>": { box, due, misses, t } }
  settings jsonb not null default '{}'::jsonb,   -- { side, hints, collapsed, t, favorites: { "<moves>": { on, t } } }
  updated_at timestamptz not null default now(),
  primary key (user_id, site)
);

-- Size cap per row, so one account can't fill the free database. Legitimate data is far smaller: progress for
-- every position in the opening tree (about 8,800) would be about 1.2 MB, and favorites for every opening ~0.3 MB.
alter table public.user_data drop constraint if exists user_data_size;
alter table public.user_data add constraint user_data_size
  check (octet_length(progress::text) <= 2000000 and octet_length(settings::text) <= 500000);

-- Row-level security: each signed-in user can only see and change their own rows.
alter table public.user_data enable row level security;
drop policy if exists "own rows" on public.user_data;
create policy "own rows" on public.user_data
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;

-- Lets a user delete their own account (and, via the cascade, their progress).
create or replace function public.delete_my_account()
returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Called by the keep-alive GitHub Action so the free project isn't paused for inactivity.
create or replace function public.keepalive()
returns integer language sql stable as $$ select 1 $$;
grant execute on function public.keepalive() to anon;

-- Usage counts: totals per hour, never who. Visitors can't touch the table, only call count_event below.
create table if not exists public.event_counts (
  hour timestamptz not null,
  site text not null,
  event text not null,
  signed_in boolean not null,
  count bigint not null,
  primary key (hour, site, event, signed_in)
);
alter table public.event_counts enable row level security; -- no policies: no direct access
revoke all on public.event_counts from anon, authenticated;

-- Adds one to this hour's total. Anyone can call it, and it runs with its owner's rights, so it accepts only the
-- names listed here and returns nothing. Past 10,000 an hour a total stops, so a flood of calls stops writing.
create or replace function public.count_event(p_site text, p_event text)
returns void language sql security definer set search_path = '' as $$
  insert into public.event_counts as c (hour, site, event, signed_in, count)
  select date_trunc('hour', now()), p_site, p_event, auth.uid() is not null, 1
  where p_site in ('main', 'test') and p_event in ('page_load', 'drill_start', 'drill_finish')
  on conflict (hour, site, event, signed_in) do update set count = c.count + 1 where c.count < 10000;
$$;
revoke execute on function public.count_event(text, text) from public;
grant execute on function public.count_event(text, text) to anon, authenticated;
