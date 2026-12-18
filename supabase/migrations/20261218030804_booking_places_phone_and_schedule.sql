create table public.booking_places (
 id bigint generated always as identity primary key,
 name text not null check (name=btrim(name) and length(name) between 1 and 200 and name ~ '[^[:space:]]')
);
create unique index booking_places_unique on public.booking_places(lower(name));
alter table public.booking_places enable row level security;
revoke all on public.booking_places from public, anon, authenticated;
grant select,insert(name) on public.booking_places to authenticated;
create policy places_read on public.booking_places for select to authenticated
 using ((select (dispatch.me()).kind) in ('staff','admin'));
create policy places_create on public.booking_places for insert to authenticated
 with check ((select (dispatch.me()).kind)='admin');

-- Reuse only the signed-in requester's latest successfully submitted phone.
create index events_booking_owner on public.events(actor,id desc) where action='book';
create function dispatch.booking_phone() returns text
 language sql stable security definer set search_path='' as $$
 select t.phone from public.events e join public.trips t on t.id=e.target
 where e.action='book' and e.actor=auth.uid() and t.owner_id=auth.uid()
 and (dispatch.me()).kind in ('staff','admin')
 order by e.id desc limit 1
$$;
create function public.booking_phone() returns text
 language sql stable security invoker set search_path='' as $$ select dispatch.booking_phone() $$;

-- Seven Bangkok calendar days. Expose only the booking name and times.
create function dispatch.driver_week(driver_id integer,first_day date)
 returns table(requester text, starts timestamptz, ends timestamptz)
 language sql stable security definer set search_path='' as $$
 select t.requester,t.starts,t.ends from public.trips t
 where (dispatch.me()).kind in ('staff','admin') and t.driver=driver_id
 and t.state in ('confirmed','ack','running')
 and t.starts < ((first_day+7)::timestamp at time zone 'Asia/Bangkok')
 and t.ends > (first_day::timestamp at time zone 'Asia/Bangkok')
 order by t.starts
$$;
create function public.driver_week(driver_id integer, first_day date)
 returns table(requester text, starts timestamptz, ends timestamptz)
 language sql stable security invoker set search_path='' as $$
 select * from dispatch.driver_week(driver_id,first_day)
$$;
revoke all on function dispatch.booking_phone(),public.booking_phone(),dispatch.driver_week(integer,date),public.driver_week(integer,date) from public,anon;
grant execute on function dispatch.booking_phone(),public.booking_phone(),dispatch.driver_week(integer,date),public.driver_week(integer,date) to authenticated;
