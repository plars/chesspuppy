#!/bin/sh
# Checks count_event in supabase/schema.sql against a throwaway Postgres: what visitors can and can't do with it.
# Needs podman (or CONTAINER=docker).
set -eu
cd "$(dirname "$0")/.."
C=${CONTAINER:-podman}
fail() { echo "FAIL: $1"; exit 1; }
trap '$C rm -f chesspuppy-count-test >/dev/null 2>&1' EXIT
$C run -d --name chesspuppy-count-test -e POSTGRES_PASSWORD=x docker.io/library/postgres:17-alpine >/dev/null
until $C exec chesspuppy-count-test pg_isready -h 127.0.0.1 -U postgres -q; do sleep 0.3; done
sql() { $C exec -i chesspuppy-count-test psql -U postgres -v ON_ERROR_STOP=1 -qtA "$@" 2>&1; }

# The parts of Supabase the schema needs, with its default of granting new tables to the public roles.
sql >/dev/null <<'SQL'
create role anon; create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
SQL
sql < supabase/schema.sql >/dev/null || fail 'schema.sql does not run'
sql < supabase/schema.sql >/dev/null || fail 'schema.sql is not safe to run again'

as() { sql -c "set role $1; $2"; }
total() { sql -c "select coalesce(sum(count), 0) from public.event_counts where $1"; }

as anon "select public.count_event('main', 'page_load'); select public.count_event('main', 'page_load')" >/dev/null
[ "$(sql -c "select hour = date_trunc('hour', now()), site, event, signed_in, count from public.event_counts")" = 't|main|page_load|f|2' ] \
  || fail 'a guest page load is not counted'
as authenticated "set test.uid = '00000000-0000-0000-0000-000000000001'; select public.count_event('test', 'drill_start')" >/dev/null
[ "$(total "site = 'test' and signed_in")" = 1 ] || fail 'a signed-in player is not counted as signed in'

# Anything not on the list is ignored.
as anon "select public.count_event('main', 'my own data'); select public.count_event('evil', 'page_load');
  select public.count_event(null, null); select public.count_event('main', 'page_load''); drop table public.event_counts; --')" >/dev/null
[ "$(sql -c 'select count(*) from public.event_counts')" = 2 ] || fail 'an unlisted name was stored'

# No direct access to the table.
for role in anon authenticated; do
  for q in 'select * from public.event_counts' "insert into public.event_counts values (now(), 'x', 'x', true, 1)" \
    'update public.event_counts set count = 0' 'delete from public.event_counts'; do
    as $role "$q" | grep -q 'permission denied' || fail "$role can run: $q"
  done
done

# The hourly cap holds.
sql -c "update public.event_counts set count = 9999 where event = 'page_load'"
as anon "select public.count_event('main', 'page_load'); select public.count_event('main', 'page_load')" >/dev/null
[ "$(total "event = 'page_load'")" = 10000 ] || fail 'the hourly cap does not hold'
echo 'PASS: count_event counts listed events only, and visitors cannot reach the table'
