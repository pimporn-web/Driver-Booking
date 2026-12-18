-- Preserve installed booking extensions and the existing driver-only branch.
do $migration$
declare
  original text := pg_get_functiondef('dispatch.command(text,jsonb)'::regprocedure);
  marker constant text := $old$when op='next' and t.state='running' then$old$;
begin
  if position(marker in original)=0 or position('op=''finish''' in original)>0 then
    raise exception 'Unexpected dispatch command definition';
  end if;
  execute replace(original, marker, $new$when op='finish' and t.state='running' then
 t.progress:=jsonb_array_length(t.stops);
 t.state:='done';
 t.actual_end:=now();
 $new$ || marker);
end $migration$;
