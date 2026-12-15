select cron.alter_job(2, command := $job$
insert into public.alerts(recipient,message)
select m.id,'summary:'||count(*)||':'||to_char(min(t.starts) at time zone 'Asia/Bangkok','HH24:MI')
from public.trips t join public.members m on ((m.driver=t.driver and m.kind='driver') or (m.id=coalesce(t.beneficiary_id,t.owner_id) and m.kind in ('staff','admin')))
where t.state in ('confirmed','ack','running')
and (t.starts at time zone 'Asia/Bangkok')::date=(now() at time zone 'Asia/Bangkok')::date+1 group by m.id
$job$);