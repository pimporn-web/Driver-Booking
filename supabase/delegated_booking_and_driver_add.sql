alter table public.trips add column beneficiary_id uuid references public.members(id);
create index trips_beneficiary_idx on public.trips(beneficiary_id);
create policy beneficiary_read on public.trips for select to authenticated using (beneficiary_id=(select (dispatch.me()).id));
CREATE OR REPLACE FUNCTION dispatch.command(op text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare
 m public.members; t public.trips; r public.requests;
 a timestamptz:=(p->>'starts')::timestamptz; b timestamptz:=(p->>'ends')::timestamptz;
 d int:=(p->>'driver')::int; k uuid:=(p->>'id')::uuid; old_d int;
begin
 if op<>'free' then perform pg_advisory_xact_lock(88572903); end if;
 m:=dispatch.me();
 if m.id is null then raise exception 'denied'; end if;
 if op in ('free','book','leave','ot') and (a is null or b is null or not isfinite(a) or not isfinite(b) or a>=b) then raise exception 'invalid'; end if;
 if op='people' and m.kind in ('staff','admin') then
 return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name) order by x.name) from public.members x join public.identities i on i.id=x.id where x.kind in ('staff','admin')),'[]');
 elsif op='add_driver' and m.kind='admin' then
 if coalesce(length(trim(p->>'name')),0) not between 1 and 100 or coalesce(length(trim(p->>'english')),0) not between 1 and 100 then raise exception 'invalid'; end if;
 insert into public.drivers(id,name,english) select coalesce(max(id),0)+1,trim(p->>'name'),trim(p->>'english') from public.drivers;
 return 'true';
 elsif op='free' then
 return coalesce((select jsonb_agg(id) from public.drivers where dispatch.available(id,a,b,null)),'[]');
 elsif op='language' then
 update public.members set lang=p->>'lang' where id=m.id;return 'true';
 elsif op='access' and m.kind='admin' and k<>m.id then
 update public.members set kind=p->>'kind',driver=d where id=k;
 if not found then raise exception 'invalid';end if;
 elsif op='gap' and m.kind='admin' then
 update public.settings set gap=(p->>'gap')::int where id;
 elsif op='book' and m.kind in ('staff','admin') then
 if a<now() or not dispatch.available(d,a,b,null) then raise exception 'busy'; end if;
 if exists(select from jsonb_array_elements(p->'stops') s where coalesce(length(trim(s->>'place')),0) not between 1 and 200 or coalesce(length(trim(s->>'task')),0) not between 1 and 500 or jsonb_typeof(s->'place')<>'string' or jsonb_typeof(s->'task')<>'string') then raise exception 'invalid';end if;
 if p->>'beneficiary_id' is not null and not exists(select from public.members x join public.identities i on i.id=x.id where x.id=(p->>'beneficiary_id')::uuid and x.kind in ('staff','admin')) then raise exception 'invalid'; end if;
 insert into public.trips(owner_id,requester,passenger,phone,driver,starts,ends,stops,beneficiary_id)
 values(m.id,m.name,coalesce((select name from public.members where id=(p->>'beneficiary_id')::uuid),p->>'passenger'),p->>'phone',d,a,b,p->'stops',coalesce((p->>'beneficiary_id')::uuid,m.id)) returning * into t;
 k:=t.id;
 elsif op in ('leave','ot') and m.kind='driver' then
 if exists(select from public.requests where driver=m.driver and category=op and state<>'declined' and starts<b and ends>a) then raise exception 'busy';end if;
 insert into public.requests(author,driver,category,starts,ends,pause,note)
 values(m.id,m.driver,op,a,b,case when op='ot' then (p->>'pause')::int else 0 end,p->>'note') returning id into k;
 insert into public.alerts(recipient,message) select id,op from public.members where kind='admin';
 elsif op in ('approved','declined') and m.kind='admin' then
 select * into strict r from public.requests where id=k and state='pending' and author<>m.id;
 if op='approved' and r.category='leave' then
 if exists(select from public.trips where driver=r.driver and state in ('confirmed','ack','running') and starts<r.ends and ends>r.starts) then raise exception 'reassign_first';end if;
 end if;
 update public.requests set state=op,reviewer=m.id,reviewed_at=now() where id=k;
 insert into public.alerts(recipient,message) values(r.author,op);
 else
 select * into strict t from public.trips where id=k and state not in ('done','cancelled');
 if op='cancel' and (m.id=t.owner_id or m.kind='admin') and t.state<>'running' then
 t.state:='cancelled';
 elsif op='assign' and m.kind='admin' and t.state<>'running' and d<>t.driver then
 if not dispatch.available(d,t.starts,t.ends,k) then raise exception 'busy'; end if;
 old_d:=t.driver;t.driver:=d;t.state:='confirmed';t.problem:=null;
 elsif m.driver=t.driver then
 case
 when op='ack' and t.state='confirmed' then t.state:='ack';
 when op='issue' and t.state in ('confirmed','ack') then
 t.state:='issue';t.problem:=left(p->>'problem',500);
 when op='start' and t.state='ack' then t.state:='running';t.actual_start:=now();
 when op='next' and t.state='running' then
 t.progress:=t.progress+1;
 if t.progress=jsonb_array_length(t.stops) then t.state:='done';t.actual_end:=now();end if;
 else raise exception 'invalid'; end case;
 else raise exception 'denied';end if;
 update public.trips set state=t.state,driver=t.driver,problem=t.problem,progress=t.progress,actual_start=t.actual_start,actual_end=t.actual_end where id=k;
 end if;
 if t.id is not null then
 insert into public.alerts(recipient,message)
 select id,op from public.members where (id<>m.id or id=t.beneficiary_id) and (driver in (t.driver,old_d) or id=t.owner_id or id=t.beneficiary_id or (kind='admin' and op='issue'));
 end if;
 insert into public.events(actor,action,target) values(m.id,op,k);
 return coalesce(to_jsonb(k),'true');
end $function$
;
