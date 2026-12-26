create table if not exists portfolio_apps(id text primary key, data jsonb not null, created timestamptz default now());
create table if not exists portfolio_events(app text references portfolio_apps(id) on delete cascade, ts timestamptz default now(), visitor text, session text, action text, path text, source text);
create index if not exists portfolio_time on portfolio_events(ts,app);
alter table portfolio_apps enable row level security;
alter table portfolio_events enable row level security;
create or replace function public.portfolio_track(site text, v text, s text, kind text, page text, ref text)
returns void language sql security definer set search_path='' as $$
insert into public.portfolio_events(app,visitor,session,action,path,source)
select id,left(v,64),left(s,64),kind,left(page,150),left(ref,100)
from public.portfolio_apps where id=site and kind in ('view','play','features','gallery','scroll50','scroll90','link') and length(s)>0 and length(v)>0;
$$;

create table if not exists portfolio_versions(
 id bigserial primary key,app text references portfolio_apps(id) on delete cascade,
 created timestamptz default now(), kind text not null,data jsonb not null);
create index if not exists portfolio_versions_app on portfolio_versions(app,id desc);
alter table portfolio_versions enable row level security;
create table if not exists portfolio_inbox(
 id bigserial primary key,app text references portfolio_apps(id) on delete cascade,
 created timestamptz default now(),kind text,email text,body text);
alter table portfolio_inbox enable row level security;
create or replace function public.portfolio_submit(site text, kind text, email text, body text)
returns integer language plpgsql security definer set search_path='' as $$
begin
 if kind not in ('newsletter','contact','feedback') or email not like '%_@_%._%' or length(email)>254 or length(body)>4000 then raise exception 'Check submission'; end if;
 insert into public.portfolio_inbox(app,kind,email,body) values(site,kind,email,body);
 return 1;
end;
$$;
