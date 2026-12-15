revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
create policy deny_client on public.identities as restrictive for all to anon,authenticated using(false) with check(false);
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table public.delivery_keys(token uuid primary key default gen_random_uuid(), expires timestamptz default now()+interval '90 seconds');
alter table public.delivery_keys enable row level security;
revoke all on public.delivery_keys from public,anon,authenticated,service_role;
grant select,delete on public.delivery_keys to service_role;
create policy server_only on public.delivery_keys as restrictive for all to anon,authenticated using(false) with check(false);
create function dispatch.notify_line() returns void language plpgsql set search_path='' as $$
declare k uuid;
begin
delete from public.delivery_keys where expires<now();
if exists(select from public.alerts where sent_at is null and attempts<5 and created_at>now()-interval '24 hours') then
insert into public.delivery_keys default values returning token into k;
perform net.http_post(url:='https://flattuhwjbjtotelwmxe.supabase.co/functions/v1/driver-line',body:=jsonb_build_object('action','deliver','key',k),timeout_milliseconds:=25000);
end if;
end $$;
revoke all on function dispatch.notify_line from public,anon,authenticated;
select cron.schedule('driver-delivery','* * * * *','select dispatch.notify_line()');
select cron.schedule('driver-summary','0 11 * * *',$job$
insert into public.alerts(recipient,message)
select m.id,'summary:'||count(*)||':'||to_char(min(t.starts) at time zone 'Asia/Bangkok','HH24:MI')
from public.trips t join public.members m on m.driver=t.driver and m.kind='driver'
where t.state in ('confirmed','ack','running')
and (t.starts at time zone 'Asia/Bangkok')::date=(now() at time zone 'Asia/Bangkok')::date+1 group by m.id
$job$);
