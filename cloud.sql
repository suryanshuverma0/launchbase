-- Launchbase analytics for your own Supabase project. npm run setup fills in the token hash.
-- Safe to run more than once: it keeps existing websites and events.
create table if not exists public.portfolio_apps(id text primary key, data jsonb not null default '{}', created timestamptz default now());
create table if not exists public.portfolio_events(seq bigint generated always as identity primary key, app text references public.portfolio_apps(id) on delete cascade, ts timestamptz default now(), visitor text, session text, action text, path text, source text);
create index if not exists portfolio_report on public.portfolio_events(app,seq);
create table if not exists public.launchbase_access(hash text primary key);
alter table public.portfolio_apps enable row level security;
alter table public.portfolio_events enable row level security;
alter table public.launchbase_access enable row level security;
revoke all on public.portfolio_apps, public.portfolio_events, public.launchbase_access from anon, authenticated;
delete from public.launchbase_access;
insert into public.launchbase_access values ('__TOKEN_HASH__');

-- Websites call this with the publishable key. It can only add events for registered websites.
create or replace function public.portfolio_track(site text, v text, s text, kind text, page text, ref text)
returns void language sql security definer set search_path='' as $$
insert into public.portfolio_events(app,visitor,session,action,path,source)
select id,left(v,64),left(s,64),kind,left(page,150),left(ref,100)
from public.portfolio_apps where id=site and kind in ('view','play','features','gallery','scroll50','scroll90','link') and length(s)>0 and length(v)>0;
$$;

-- Only the dashboard knows the private token, so only it can read or remove events.
create or replace function public.launchbase_dashboard(token text, operation text, ids text[], since_ts timestamptz, after_seq bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb := '[]';
begin
 if not exists(select 1 from public.launchbase_access where hash=encode(sha256(convert_to(token,'UTF8')),'hex')) then
  raise exception 'Not allowed' using errcode='42501';
 end if;
 if operation='register' then
  insert into public.portfolio_apps(id) select unnest(ids) on conflict do nothing;
 elsif operation='remove' then
  delete from public.portfolio_apps where id=any(ids);
 elsif operation='report' then
  select coalesce(jsonb_agg(e order by e.seq),'[]') into result from (
   select seq,app,visitor,session,action,path,source,ts from public.portfolio_events
   where app=any(ids) and ts>=since_ts and seq>after_seq order by seq limit 2000) e;
 else raise exception 'Unknown operation';
 end if;
 return result;
end;
$$;
revoke all on function public.launchbase_dashboard(text,text,text[],timestamptz,bigint) from public;
grant execute on function public.portfolio_track(text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.launchbase_dashboard(text,text,text[],timestamptz,bigint) to anon, authenticated;
