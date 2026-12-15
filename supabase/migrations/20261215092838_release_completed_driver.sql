-- Finished trips release their slot immediately. Keep scheduled and actual times for reporting.
create or replace function dispatch.available(d integer, a timestamptz, b timestamptz, skip uuid)
returns boolean language sql stable set search_path=public,pg_temp as $$
 select not exists (
   select from public.trips t cross join public.settings s
   where t.driver=d and t.id is distinct from skip
     and t.state not in ('cancelled','issue','done')
     and t.starts < b + make_interval(mins=>s.gap)
     and t.ends > a - make_interval(mins=>s.gap)
 ) and not exists (
   select from public.requests r
   where r.driver=d and r.category='leave' and r.state='approved'
     and r.starts<b and r.ends>a
 )
$$;
revoke all on function dispatch.available(integer,timestamptz,timestamptz,uuid) from public,anon,authenticated;
