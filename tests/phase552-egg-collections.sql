-- Synthetic disposable CI database; never run against BETA or LIVE.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
do $$
declare f uuid:='00000000-0000-4000-8000-000000000001'; a uuid:=gen_random_uuid(); new_id uuid:=gen_random_uuid(); s jsonb;
begin
 insert into public.farm_records(farm_id,record_type,payload) values(f,'hatch','{"fv_egg_collection":true,"date":"2026-12-17","eggs":99,"discarded":9}');
 perform public.fv544_egg_stock_action(f,'count',a,'{"quantity":50,"date":"2026-12-17","reason":"","expected_anchor":null}');
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'50' then raise exception 'Old collection counted at baseline';end if;
 insert into public.farm_records(id,farm_id,record_type,payload) values(new_id,f,'hatch','{"fv_egg_collection":true,"fv552_net_stock":true,"date":"2026-12-17","eggs":12,"eating":5,"hatching":3,"discarded":2,"undecided":2}');
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'60' then raise exception 'Stock not net of discard';end if;
 insert into public.farm_records(farm_id,record_type,payload) values
 (f,'hatch','{"fv_egg_collection":true,"date":"2026-12-17","eggs":4,"discarded":1}'),
 (f,'hatch','{"fv_egg_collection":true,"fv552_net_stock":true,"date":"2026-12-17","eggs":3,"eating":0,"hatching":0,"discarded":3,"undecided":0}'),
 (f,'hatch','{"fv_egg_collection":true,"fv552_net_stock":true,"date":"2026-12-17","eggs":99,"eating":1,"hatching":0,"discarded":0,"undecided":0}'),
 (f,'hatch','{"fv_egg_collection":true,"fv552_net_stock":true,"date":"2026-12-17","eggs":99,"eating":99,"hatching":0,"discarded":-1,"undecided":1}');
 s:=public.fv544_egg_stock_snapshot(f);
 if s->>'balance'<>'64' then raise exception 'Legacy, all discarded or malformed categories incorrectly counted: %',s;end if;
 if (select payload->>'eggs' from public.farm_records where id=new_id)<>'12' then raise exception 'Production total mutated';end if;
 update public.farm_records set payload=payload||'{"_fv_trashed_at":"2026-12-17T10:00:00Z"}' where id=new_id;
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'54' then raise exception 'Trashed collection counted';end if;
end $$;
rollback;
