-- Synthetic only. No real projects or accounts.
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
do $$
declare f uuid:='00000000-0000-4000-8000-000000000001'; other_bird uuid:='00000000-0000-4000-8000-000000000099';
 b uuid; incoming uuid; t uuid:=gen_random_uuid(); e uuid; ledger uuid:=gen_random_uuid(); old uuid; old_bird uuid; sale_before jsonb;
 req jsonb; result jsonb; rowp jsonb; changed timestamptz; v jsonb;
begin
 insert into public.farm_records(farm_id,record_type,payload) values(f,'bird','{"id":"QA-OUT","name":"QA outgoing bird","breed":"Silkie","type":"Chicken","status":"active","pen":null}') returning id into b;
 req:=jsonb_build_object('date','2026-12-17','partner','Synthetic QA','notes','','cash_in_cents',0,'cash_out_cents',500,
 'outgoing',jsonb_build_array(jsonb_build_object('category','bird','description','Synthetic birds','quantity',1)),
 'incoming',jsonb_build_array(jsonb_build_object('category','bird','description','Synthetic incoming','quantity',1),jsonb_build_object('category','eggs','description','Synthetic eggs','quantity',12)),
 'outgoing_ids',jsonb_build_array(b),'register_incoming',jsonb_build_array(jsonb_build_object('tag','QA-IN','name','','breed','Silkie','species','Chicken','sex','Unknown')));
 result:=public.fv543_trade_action(f,'create',t,req);
 if result->>'id'<>t::text or result->>'incoming_registered'<>'1' or result->>'outgoing_registered'<>'1' then raise exception 'Trade result invalid'; end if;
 select payload into rowp from public.farm_records where id=t;
 incoming:=(rowp->'incoming_bird_ids'->>0)::uuid;e:=(rowp->>'trade_cash_expense_id')::uuid;
 if rowp->>'amount_cents'<>'0' or rowp->>'transaction_kind'<>'trade' or rowp->>'trade_cash_out_cents'<>'500' or rowp->>'sales_vault'<>'false' then raise exception 'Cash / trade classification invalid'; end if;
 if not exists(select 1 from public.farm_records where id=b and payload->>'status'='transferred' and payload->>'sold'='false' and payload->>'fv_trade_out_id'=t::text and payload->'pen'='null') then raise exception 'Outgoing bird not marked transferred'; end if;
 if not exists(select 1 from public.farm_records where id=incoming and payload->>'id'='QA-IN' and payload->>'name'='Unnamed bird' and payload->>'status'='active' and payload->>'fv_trade_in_id'=t::text) then raise exception 'Incoming bird not registered'; end if;
 if not exists(select 1 from public.farm_records where id=e and record_type='expense' and payload->>'amount_cents'='500' and payload->>'fv_trade_cash_out_id'=t::text) then raise exception 'Cash paid not linked'; end if;
 if public.fv543_trade_action(f,'create',t,req)->>'unchanged'<>'true' then raise exception 'Retry was not idempotent'; end if;
 if (select count(*) from public.farm_records where payload->>'id'='QA-IN')<>1 then raise exception 'Duplicate incoming bird'; end if;
 begin perform public.fv543_trade_action(f,'create',gen_random_uuid(),req);raise exception 'Accepted already transferred bird';exception when raise_exception then if sqlerrm='Accepted already transferred bird' then raise; end if;end;
 begin perform public.fv543_trade_action(f,'create',gen_random_uuid(),req||jsonb_build_object('outgoing_ids',jsonb_build_array(other_bird)));raise exception 'Accepted cross-farm bird';exception when raise_exception then if sqlerrm='Accepted cross-farm bird' then raise;end if;end;
 begin perform public.fv543_trade_action(f,'create',gen_random_uuid(),req||jsonb_build_object('outgoing_ids','[]'::jsonb));raise exception 'Accepted duplicate incoming tag';exception when raise_exception then if sqlerrm='Accepted duplicate incoming tag' then raise;end if;end;
 begin perform public.fv543_trade_action(f,'void',t,'{}');raise exception 'Allowed automatic inventory reversal';exception when raise_exception then if sqlerrm='Allowed automatic inventory reversal' then raise; end if;end;
 begin update public.farm_records set payload=payload||'{"status":"active"}'::jsonb where id=b;raise exception 'Allowed direct trade bird reactivation';exception when raise_exception then if sqlerrm='Allowed direct trade bird reactivation' then raise;end if;end;
 begin update public.farm_records set payload=payload||'{"amount_cents":900}'::jsonb where id=t;raise exception 'Allowed direct trade edit';exception when raise_exception then if sqlerrm='Allowed direct trade edit' then raise;end if;end;
 begin perform public.flockvault_void_sale(f,t);raise exception 'Allowed regular sale void on trade';exception when raise_exception then if sqlerrm='Allowed regular sale void on trade' then raise;end if;end;
 -- Ledger-only actual zero-cash trade and safe void + separate actual cash out.
 req:=jsonb_build_object('date','2026-12-17','cash_in_cents',0,'cash_out_cents',200,'outgoing',jsonb_build_array(jsonb_build_object('category','eggs','description','QA eggs','quantity',12)),
 'incoming',jsonb_build_array(jsonb_build_object('category','supplies','description','QA feed','quantity',1)),'outgoing_ids','[]'::jsonb,'register_incoming','[]'::jsonb);
 perform public.fv543_trade_action(f,'create',ledger,req);
 select (payload->>'trade_cash_expense_id')::uuid into e from public.farm_records where id=ledger;
 perform public.fv543_trade_action(f,'void',ledger,'{}');
 if (select count(*) from public.farm_records where id in (ledger,e) and payload->>'voided'='true')<>2 then raise exception 'Trade and cash companion not both voided';end if;
 if public.fv543_trade_action(f,'void',ledger,'{}')->>'unchanged'<>'true' then raise exception 'Void retry not idempotent';end if;
 -- The pre-existing bird-sale RPC must not accept forged trade markers.
 insert into public.farm_records(farm_id,record_type,payload) values(f,'bird','{"id":"QA-FORGE","name":"QA forge guard","status":"active","pen":null}') returning id into old_bird;
 begin
 perform public.flockvault_record_bird_sale(f,jsonb_build_object('sale_date','2026-12-15','sales_vault',true,'is_test',false,'sale_type','single','description','QA forged marker','amount_cents',100,'quantity',1,'transaction_kind','trade','bird_record_ids',jsonb_build_array(old_bird)),array[old_bird]);
 raise exception 'Legacy RPC accepted forged trade marker';
 exception when raise_exception then if sqlerrm='Legacy RPC accepted forged trade marker' then raise;end if;end;
 -- Existing actual sale conversion must not alter inventory history again.
 insert into public.farm_records(farm_id,record_type,payload) values(f,'bird','{"id":"QA-LEGACY-OUT","name":"QA legacy bird","status":"active","pen":null}') returning id into old_bird;
 old:=public.flockvault_record_bird_sale(f,jsonb_build_object('sale_date','2026-12-15','sales_vault',true,'is_test',false,'sale_type','single','description','QA prior barter','amount_cents',1,'quantity',1,'bird_record_ids',jsonb_build_array(old_bird)),array[old_bird]);
 select payload into sale_before from public.farm_records where id=old_bird;
 select updated_at into changed from public.farm_records where id=old;
 v:=jsonb_build_object('expected_updated_at',changed,'cash_in_cents',0,'cash_out_cents',0,'incoming',jsonb_build_array(jsonb_build_object('category','eggs','description','QA received eggs','quantity',12)),'outgoing_ids','[]'::jsonb,'register_incoming','[]'::jsonb);
 perform public.fv543_trade_action(f,'convert',old,v);
 if (select payload from public.farm_records where id=old_bird) is distinct from sale_before then raise exception 'Conversion moved existing bird again';end if;
 if not exists(select 1 from public.farm_records where id=old and payload->>'trade_converted'='true' and payload->>'amount_cents'='0' and payload->'trade_original_sale'->>'amount_cents'='1' and payload->'bird_record_ids'->>0=old_bird::text) then raise exception 'Conversion failed to preserve original history';end if;
 if public.fv543_trade_action(f,'convert',old,v)->>'unchanged'<>'true' then raise exception 'Conversion retry not idempotent';end if;
 -- Ensure newly saved trade records are carried by the existing consistent backup.
 if not exists(select 1 from jsonb_array_elements(public.fv533_backup_snapshot(f)->'tables'->'farm_records') r where r->>'id'=t::text and r->'payload'->>'transaction_kind'='trade') then raise exception 'Trade missing from complete data backup';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013","role":"authenticated"}',true);
do $$ begin
 if (select count(*) from public.farm_records where payload->>'transaction_kind'='trade')<>0 then raise exception 'Member can see private trade records';end if;
 begin perform public.fv543_trade_action('00000000-0000-4000-8000-000000000001','create',gen_random_uuid(),'{}');raise exception 'Member can record trade';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.fv543_trade_action(uuid,text,uuid,jsonb)','execute') then raise exception 'Anon has trade RPC execute';end if;
end $$;
rollback;
