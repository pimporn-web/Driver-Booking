begin;
insert into public.drivers(id,name,english) values(-112,'test112','test112');
insert into auth.users(id) select ('00000000-0000-4000-a000-00000000011'||n)::uuid from generate_series(1,4) n;
insert into public.members(id,name,kind) select ('00000000-0000-4000-a000-00000000011'||n)::uuid,'test'||n,case n when 3 then 'admin' when 4 then 'pending' else 'staff' end from generate_series(1,4) n;
set local role authenticated;
do $$
declare
 a text:='00000000-0000-4000-a000-000000000111';
 b text:='00000000-0000-4000-a000-000000000112';
 p jsonb:='{"starts":"2091-01-01T23:00+07","ends":"2091-01-02T01:00+07","passenger":"test","phone":"0800000001","driver":-112,"stops":[{"place":"A","task":"Pickup","kind":"pickup"},{"place":"B","task":"Drop off","kind":"dropoff"}]}';
 k jsonb;
begin
 perform set_config('request.jwt.claim.sub',a,true);
 k:=public.dispatch_action('book',p);
 if public.booking_phone() is distinct from '0800000001' then raise exception 'first phone';end if;
 perform public.dispatch_action('book',p||'{"starts":"2091-01-09T08:00+07","ends":"2091-01-09T10:00+07","phone":"0800000002"}'::jsonb);
 if public.booking_phone() is distinct from '0800000002' then raise exception 'changed phone';end if;
 perform set_config('request.jwt.claim.sub',b,true);
 if public.booking_phone() is not null or exists(select from public.trips where driver=-112) then raise exception 'private data';end if;
 if (select count(*) from public.driver_week(-112,'2091-01-02') where requester='test1')<>1 then raise exception 'overnight';end if;
 begin insert into public.booking_places(name) values('blocked');raise exception 'staff insert';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000000113',true);
 insert into public.booking_places(name) values('test112');
 perform public.dispatch_action('cancel',jsonb_build_object('id',k));
 if exists(select from public.driver_week(-112,'2091-01-02')) then raise exception 'cancelled';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-a000-000000000114',true);
 if exists(select from public.driver_week(-112,'2091-01-09')) or exists(select from public.booking_places) then raise exception 'pending';end if;
end $$;
select 'passed' as result;
rollback;
