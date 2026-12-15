-- TESTING ONLY: transactional synthetic signup test. No emails sent; rolls back all writes.
begin;
do $$
declare
 v_email text:='fv52-founder-'||gen_random_uuid()||'@example.invalid';
 v_dev_email text:='fv52-dev-'||gen_random_uuid()||'@example.invalid';
 v_code text;
 v_uid uuid:=gen_random_uuid();
 v_dev uuid:=gen_random_uuid();
 v_rejected boolean:=false;
begin
 if (select count(*) from fv_founder_private.slots)<>10 then raise exception 'Slot count must be exactly ten'; end if;
 v_code:=fv_founder_private.issue_invite(1::smallint,v_email,14);
 begin
   insert into auth.users(id,email,raw_user_meta_data,created_at,updated_at)
   values(v_uid,v_email,jsonb_build_object('display_name','Synthetic Founder','farm_name','Synthetic FV Farm','founding_code',repeat('0',64)),now(),now());
 exception when raise_exception then
   if sqlerrm='Valid founding invitation required' then v_rejected:=true; else raise; end if;
 end;
 if not v_rejected then raise exception 'Incorrect code accepted'; end if;
 insert into auth.users(id,email,raw_user_meta_data,created_at,updated_at)
 values(v_uid,v_email,jsonb_build_object('display_name','Synthetic Founder','farm_name','Synthetic FV Farm','founding_code',v_code),now(),now());
 if not exists(select 1 from public.farm_members where user_id=v_uid and role='owner') then raise exception 'Signup farm bootstrap failed'; end if;
 if not exists(select 1 from fv_founder_private.slots where slot_no=1 and reserved_by=v_uid and invite_code_hash is null) then raise exception 'Single-use reserve failed'; end if;
 if exists(select 1 from auth.users where id=v_uid and raw_user_meta_data ? 'founding_code') then raise exception 'Raw invitation code retained'; end if;
 if exists(select 1 from public.fv_founder_entitlements where user_id=v_uid) then raise exception 'Unconfirmed account got lifetime access'; end if;
 update auth.users set email_confirmed_at=now() where id=v_uid;
 if not exists(select 1 from public.fv_founder_entitlements where user_id=v_uid and slot_no=1 and lifetime_free) then raise exception 'Verified founder lifetime entitlement missing'; end if;
 v_rejected:=false;
 begin perform fv_founder_private.issue_invite(1::smallint,v_email,14); exception when raise_exception then if sqlerrm='Founding slot unavailable' then v_rejected:=true; else raise; end if; end;
 if not v_rejected then raise exception 'Claimed slot recycled'; end if;
 v_rejected:=false;
 begin perform fv_founder_private.issue_invite(11::smallint,'fv52-eleven@example.invalid',14); exception when raise_exception then if sqlerrm='Founding slot unavailable' then v_rejected:=true; else raise; end if; end;
 if not v_rejected then raise exception 'Eleventh slot allowed'; end if;
 insert into public.beta_invites(email) values(v_dev_email);
 insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at,created_at,updated_at)
 values(v_dev,v_dev_email,jsonb_build_object('display_name','Synthetic Developer','farm_name','Synthetic Dev Farm'),now(),now(),now());
 if not exists(select 1 from public.farm_members where user_id=v_dev and role='owner') then raise exception 'Existing development signup changed'; end if;
 if exists(select 1 from public.fv_founder_entitlements where user_id=v_dev) then raise exception 'Development signup consumed founder entitlement'; end if;
 perform set_config('fv.test.founder',v_uid::text,true);
 perform set_config('fv.test.dev',v_dev::text,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv.test.founder'),'role','authenticated')::text,true);
do $$ begin
 if not exists(select 1 from public.fv_founder_entitlements where user_id=auth.uid() and lifetime_free) then raise exception 'Founder cannot see entitlement'; end if;
 begin update public.fv_founder_entitlements set lifetime_free=false where user_id=auth.uid(); raise exception 'User could edit entitlement'; exception when insufficient_privilege then null; end;
 begin perform count(*) from fv_founder_private.slots; raise exception 'Private invite slots accessible'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fv.test.dev'),'role','authenticated')::text,true);
do $$ begin
 if exists(select 1 from public.fv_founder_entitlements) then raise exception 'Nonfounder can see another entitlement'; end if;
 begin insert into public.fv_founder_entitlements(user_id,slot_no) values(auth.uid(),2); raise exception 'Nonfounder granted own entitlement'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'PASS: 10 slots, invalid code refused, single-use code removed, independent farm provisioned, lifetime grant after email confirmation, old dev signup unaffected, eleventh slot denied, RLS and entitlement tampering blocked; rolled back' as results;