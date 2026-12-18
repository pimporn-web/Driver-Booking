begin;
update public.settings set gap=30;
insert into public.drivers(id,name,english) values(-101,'rollback-101','Test');
insert into auth.users(id) values('00000000-0000-4000-a000-000000000101'),('00000000-0000-4000-a000-000000000102');
insert into public.members(id,name,kind,driver) values
 ('00000000-0000-4000-a000-000000000101','test','driver',-101),
 ('00000000-0000-4000-a000-000000000102','test','staff',null);
insert into public.requests(author,driver,category,starts,ends,note,state)
 values('00000000-0000-4000-a000-000000000101',-101,'leave',now()+interval '6h',now()+interval '7h','test','approved');
set local role authenticated;
do $$
declare
 staff constant text:='00000000-0000-4000-a000-000000000102';
 drv constant text:='00000000-0000-4000-a000-000000000101';
 p jsonb:='{"driver":-101,"passenger":"test","phone":"0800000000","stops":[{"place":"a","task":"b"},{"place":"c","task":"d"}]}';
 slot jsonb:=jsonb_build_object('starts',now()+interval '1 minute','ends',now()+interval '1 hour');
 k uuid;
begin
 perform set_config('request.jwt.claim.sub',staff,true);
 k:=(public.dispatch_action('book',p||jsonb_build_object('starts',now(),'ends',now()+interval '2 hours'))#>>'{}')::uuid;
 perform public.dispatch_action('book',p||jsonb_build_object('starts',now()+interval '3 hours','ends',now()+interval '4 hours'));
 perform set_config('request.jwt.claim.sub',drv,true);
 perform public.dispatch_action('ack',jsonb_build_object('id',k));
 perform public.dispatch_action('start',jsonb_build_object('id',k));
 perform public.dispatch_action('next',jsonb_build_object('id',k));
 if public.dispatch_action('free',slot) @> '[-101]' then raise exception 'released before final stop'; end if;
 perform public.dispatch_action('next',jsonb_build_object('id',k));
 perform set_config('request.jwt.claim.sub',staff,true);
 if not exists(select from public.trips where id=k and state='done' and actual_end=now() and ends=now()+interval '2 hours') then raise exception 'history lost';end if;
 if not public.dispatch_action('free',slot) @> '[-101]' then raise exception 'still busy';end if;
 if public.dispatch_action('free',slot||jsonb_build_object('ends',now()+interval '151 minutes')) @> '[-101]' then raise exception 'buffer lost';end if;
 if public.dispatch_action('free',jsonb_build_object('starts',now()+interval '6h','ends',now()+interval '7h')) @> '[-101]' then raise exception 'leave lost';end if;
 k:=(public.dispatch_action('book',p||slot)#>>'{}')::uuid;
 if public.dispatch_action('free',slot) @> '[-101]' then raise exception 'duplicate allowed';end if;
 perform set_config('request.jwt.claim.sub',drv,true);
 perform public.dispatch_action('ack',jsonb_build_object('id',k));
 perform public.dispatch_action('start',jsonb_build_object('id',k));
 perform set_config('request.jwt.claim.sub',staff,true);
 begin
   perform public.dispatch_action('finish',jsonb_build_object('id',k));
   raise exception 'staff finished trip';
 exception when others then
   if sqlerrm <> 'denied' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',drv,true);
 perform public.dispatch_action('finish',jsonb_build_object('id',k));
 perform set_config('request.jwt.claim.sub',staff,true);
 if not exists(select from public.trips where id=k and state='done' and progress=2 and actual_end=now()) then raise exception 'direct finish failed';end if;
 perform public.dispatch_action('book',p||slot);
end $$;
select 'passed' as release_test;
rollback;
