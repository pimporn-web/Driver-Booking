create schema dispatch;
revoke all on schema dispatch from public;
grant usage on schema dispatch to authenticated;
create table public.drivers(id int primary key, name text unique not null, english text not null);
-- Production roster provisioned separately. Never publish employee names.
create table public.members(
 id uuid primary key references auth.users, name text not null check(length(name) between 1 and 100),
 kind text not null default 'pending' check(kind in ('pending','staff','driver','admin','disabled')),
 driver int unique references public.drivers,
 lang text not null default 'th' check(lang in ('en','th')),
 check((kind='driver')=(driver is not null)));
create table public.identities(id uuid primary key references public.members, line_id text unique not null);
create table public.settings(id boolean primary key default true check(id), gap int not null check(gap between 0 and 180));
insert into public.settings(gap) values(30);
create table public.trips(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.members,
 requester text not null, passenger text not null check(length(trim(passenger)) between 1 and 100),
 phone text not null check(phone ~ '^[+0-9 -]{7,20}$' and length(regexp_replace(phone,'[^0-9]','','g'))>=7),
 driver int not null references public.drivers, starts timestamptz not null, ends timestamptz not null check(ends>starts),
 stops jsonb not null check(jsonb_array_length(stops) between 1 and 30 and octet_length(stops::text)<30000),
 state text not null default 'confirmed' check(state in ('confirmed','ack','running','done','issue','cancelled')),
 progress int not null default 0, actual_start timestamptz, actual_end timestamptz, problem text);
create index trips_owner on public.trips(owner_id);
create index trips_time on public.trips(driver,starts,ends);
create table public.requests(
 id uuid primary key default gen_random_uuid(), author uuid not null references public.members,
 driver int not null references public.drivers, category text not null check(category in ('leave','ot')),
 starts timestamptz not null, ends timestamptz not null check(ends>starts),
 pause int not null default 0 check(pause>=0 and pause*60.0<extract(epoch from ends-starts)),
 note text not null check(length(trim(note)) between 1 and 500),
 state text not null default 'pending' check(state in ('pending','approved','declined')),
 reviewer uuid references public.members, reviewed_at timestamptz);
create index requests_time on public.requests(driver,starts,ends);
create index requests_author on public.requests(author);
create index requests_reviewer on public.requests(reviewer);
create table public.events(id bigint generated always as identity primary key, actor uuid, action text not null, target uuid, created_at timestamptz default now());
create table public.alerts(id uuid primary key default gen_random_uuid(), recipient uuid not null references public.members, message text not null, created_at timestamptz default now(), sent_at timestamptz, attempts int default 0);
create index alerts_user on public.alerts(recipient,created_at);
create index alerts_pending on public.alerts(created_at) where sent_at is null;
do $$
declare t text;
begin
foreach t in array array['drivers','members','identities','settings','trips','requests','events','alerts'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 if t<>'identities' then execute format('grant select on public.%I to authenticated',t); end if;
end loop;
end $$;
grant select,insert on public.identities,public.members to service_role;
grant select,update on public.alerts to service_role;
create function dispatch.me() returns public.members language sql stable security definer set search_path='' as $$
 select m from public.members m where id=(select auth.uid()) and kind not in ('disabled','pending')
$$;
revoke all on function dispatch.me() from public,anon;
grant execute on function dispatch.me() to authenticated;
create policy member_read on public.members for select to authenticated using(id=(select auth.uid()) or (select (dispatch.me()).kind)='admin');
create policy driver_list on public.drivers for select to authenticated using((select (dispatch.me()).kind) is not null);
create policy config_read on public.settings for select to authenticated using((select (dispatch.me()).kind) is not null);
create policy trip_read on public.trips for select to authenticated using((select (dispatch.me()).kind)='admin' or owner_id=(select (dispatch.me()).id) or driver=(select (dispatch.me()).driver));
create policy request_read on public.requests for select to authenticated using((select (dispatch.me()).kind)='admin' or author=(select (dispatch.me()).id));
create policy event_read on public.events for select to authenticated using((select (dispatch.me()).kind)='admin');
create policy alerts_read on public.alerts for select to authenticated using(recipient=(select (dispatch.me()).id));
