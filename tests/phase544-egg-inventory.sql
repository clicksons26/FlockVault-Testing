-- Disposable QA only, rolled back. No actual data.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
do $$
declare f uuid:='00000000-0000-4000-8000-000000000001'; other_farm uuid:='00000000-0000-4000-8000-000000000002'; a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();m uuid:=gen_random_uuid(); batch uuid; review_batch uuid; old_id uuid; s jsonb;d jsonb; req jsonb; trade_id uuid:=gen_random_uuid();
begin
 insert into public.farm_records(farm_id,record_type,payload) values(f,'hatch','{"fv_egg_collection":true,"date":"2026-12-17","eggs":99}') returning id into old_id;
 if public.fv544_egg_stock_snapshot(f)->'anchor'<>'null'::jsonb then raise exception 'Unexpected count';end if;
 d:='{"quantity":50,"date":"2026-12-17","reason":"","expected_anchor":null}';
 perform public.fv544_egg_stock_action(f,'count',a,d);
 if public.fv544_egg_stock_action(f,'count',a,d)->>'unchanged'<>'true' then raise exception 'Count retry failed';end if;
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'50' then raise exception 'Historical collection counted';end if;
 insert into public.farm_records(farm_id,record_type,payload) values
 (f,'hatch','{"fv_egg_collection":true,"fv438_queue_id":"QA-collection","date":"2026-12-17","eggs":12}'),
 (f,'hatch','{"fv_egg_collection":true,"fv438_queue_id":"QA-collection","date":"2026-12-17","eggs":12}'),
 (f,'sale','{"sales_vault":true,"sale_type":"eggs","quantity":3,"sale_date":"2026-12-17","amount_cents":100,"is_test":false}'),
 (f,'sale','{"sales_vault":true,"sale_type":"eggs","quantity":99,"sale_date":"2026-12-17","amount_cents":100,"is_test":true}'),
 (f,'sale','{"sales_vault":true,"sale_type":"eggs","quantity":99,"sale_date":"2026-12-17","amount_cents":100,"voided":true}'),
 (f,'hatch','{"fv427_kind":"eggs","date":"2026-12-17","eggs":100}'),
 (f,'hatch','{"incubation_batch":true,"fv544_egg_source":"external","set_date":"2026-12-17","eggs_set":30}');
 insert into public.farm_records(farm_id,record_type,payload) values(f,'hatch','{"incubation_batch":true,"name":"QA batch","fv544_egg_source":"from_stock","set_date":"2026-12-17","eggs_set":6}') returning id into batch;
 insert into public.farm_records(farm_id,record_type,payload) values(f,'hatch','{"incubation_batch":true,"set_date":"2026-12-17","eggs_set":4}') returning id into review_batch;
 req:='{"date":"2026-12-17","cash_in_cents":0,"cash_out_cents":0,"outgoing":[{"category":"eggs","description":"QA eggs","quantity":2}],"incoming":[{"category":"eggs","description":"QA eggs","quantity":5}],"outgoing_ids":[],"register_incoming":[]}';
 perform public.fv543_trade_action(f,'create',trade_id,req);
 s:=public.fv544_egg_stock_snapshot(f);
 if s->>'balance'<>'56' or s->>'pending'<>'1' then raise exception 'Sources, trade, duplicate or exclusion wrong: %',s;end if;
 insert into public.farm_records(farm_id,record_type,payload) values(f,'hatch',jsonb_build_object('incubation_management_event',true,'action','batch_correction','batch_id',batch,'changes',jsonb_build_object('eggs_set',8)));
 insert into public.farm_records(farm_id,record_type,payload) values(f,'hatch',jsonb_build_object('incubation_management_event',true,'action','archive_batch','batch_id',batch));
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'54' then raise exception 'Correction or archive incorrect';end if;
 perform public.fv544_egg_stock_action(f,'review',gen_random_uuid(),jsonb_build_object('source_id',review_batch,'mode','include','reason','QA source','expected_anchor',a));
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'50' then raise exception 'Review incorrect';end if;
 perform public.fv544_egg_stock_action(f,'movement',m,jsonb_build_object('quantity',2,'direction','out','date','2026-12-17','reason','QA use','expected_anchor',a));
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'48' then raise exception 'Manual movement incorrect';end if;
 perform public.fv544_egg_stock_action(f,'void',gen_random_uuid(),jsonb_build_object('source_id',m,'reason','QA correction','expected_anchor',a));
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'50' then raise exception 'Void incorrect';end if;
 begin perform public.fv544_egg_stock_snapshot(other_farm);raise exception 'Cross-farm read allowed';exception when insufficient_privilege then null;end;
 begin perform public.fv544_egg_stock_action(other_farm,'count',gen_random_uuid(),d);raise exception 'Cross-farm write allowed';exception when insufficient_privilege then null;end;
 begin insert into public.farm_records(farm_id,record_type,payload) values(f,'hatch','{"fv544_egg_inventory":true,"kind":"count"}');raise exception 'Forged count accepted';exception when raise_exception then if sqlerrm='Forged count accepted' then raise;end if;end;
 begin update public.farm_records set payload=payload||'{"quantity":999}' where id=a;raise exception 'Count update accepted';exception when raise_exception then if sqlerrm='Count update accepted' then raise;end if;end;
 perform public.fv544_egg_stock_action(f,'count',b,jsonb_build_object('quantity',7,'date','2026-12-17','reason','QA recount','expected_anchor',a));
 if public.fv544_egg_stock_snapshot(f)->>'balance'<>'7' then raise exception 'Recount reused prior movements';end if;
 begin perform public.fv544_egg_stock_action(f,'movement',gen_random_uuid(),jsonb_build_object('quantity',2,'direction','in','date','2026-12-17','reason','QA stale','expected_anchor',a));raise exception 'Stale anchor accepted';exception when raise_exception then if sqlerrm='Stale anchor accepted' then raise;end if;end;
 if (select payload->>'eggs' from public.farm_records where id=old_id)<>'99' then raise exception 'Original record mutated';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013","role":"authenticated"}',true);
do $$ begin
 begin perform public.fv544_egg_stock_snapshot('00000000-0000-4000-8000-000000000001');raise exception 'Member read allowed';exception when insufficient_privilege then null;end;
 begin perform public.fv544_egg_stock_action('00000000-0000-4000-8000-000000000001','count',gen_random_uuid(),'{}');raise exception 'Member write allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin if has_function_privilege('anon','public.fv544_egg_stock_snapshot(uuid)','EXECUTE') or has_function_privilege('anon','public.fv544_egg_stock_action(uuid,text,uuid,jsonb)','EXECUTE') then raise exception 'Anonymous privilege present';end if;end$$;
rollback;
