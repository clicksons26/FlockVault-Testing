-- Phase 52.3: beta stabilization. Preserve existing records and sessions.
CREATE OR REPLACE FUNCTION public.flockvault_incubation_to_nursery(p_farm uuid, p_batch_id uuid, p_count integer, p_hatch_date text, p_group_name text, p_brooder_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare v_batch public.farm_records%rowtype; v_brooder public.farm_records%rowtype;
 v_used bigint; v_group uuid; v_set_date text;
begin
 if not public.is_farm_manager(p_farm) then raise exception 'Manager access required'; end if;
 if p_count is null or p_count<1 or p_count>10000 or p_group_name is null
    or length(btrim(p_group_name)) not between 1 and 100
    or p_hatch_date is null or p_hatch_date !~ '^\d{4}-\d{2}-\d{2}$'
 then raise exception 'Invalid hatch details'; end if;
 if to_char(to_date(p_hatch_date,'YYYY-MM-DD'),'YYYY-MM-DD')<>p_hatch_date
 then raise exception 'Invalid hatch date'; end if;
 perform pg_advisory_xact_lock(hashtext(p_farm::text));
 select * into v_batch from public.farm_records where id=p_batch_id and farm_id=p_farm
 and record_type='hatch' and payload->>'incubation_batch'='true';
 if not found then raise exception 'Incubation batch not found'; end if;
 v_set_date:=v_batch.payload->>'set_date';
 if p_hatch_date<v_set_date then raise exception 'Hatch date precedes egg set date'; end if;
 select coalesce(sum((x.payload->>'hatched_count')::integer),0) into v_used
 from public.farm_records x where x.farm_id=p_farm and x.record_type='hatch'
 and x.payload->>'nursery_group'='true' and x.payload->>'incubation_batch_id'=p_batch_id::text;
 if v_used+p_count>(v_batch.payload->>'eggs_set')::integer
 then raise exception 'Transfer exceeds eggs set (already transferred: %)',v_used; end if;
 select * into v_brooder from public.farm_records x where x.farm_id=p_farm and x.record_type='pen'
 and x.id=p_brooder_id and nullif(x.payload->>'_fv_trashed_at','') is null
 and (lower(btrim(coalesce(x.payload->>'type','')))='brooder' or lower(btrim(coalesce(x.payload->>'name',''))) in ('hillbilly hatch house','hillbilly hatch house (brooder)'));

 if not found then raise exception 'Select an active brooder belonging to this farm'; end if;
 insert into public.farm_records(farm_id,record_type,payload,created_by)
 values(p_farm,'hatch',jsonb_build_object(
 'nursery_group',true,'name',btrim(p_group_name),'hatch_date',p_hatch_date,
 'species',coalesce(v_batch.payload->>'species','chicken'),
 'breed',coalesce(v_batch.payload->>'breed','Unspecified'),
 'hatched_count',p_count,'parents','',
 'notes','Linked from incubation batch '||coalesce(v_batch.payload->>'name',''),
 'brooder_pen_id',coalesce(v_brooder.payload->>'id',v_brooder.id::text),
 'brooder_name',coalesce(v_brooder.payload->>'name','Unnamed brooder'),
 'incubation_batch_id',p_batch_id::text,
 'incubator',v_batch.payload->>'incubator',
 '_flockvault_source','phase39-1-incubation-to-nursery'
 ),auth.uid()) returning id into v_group;
 return jsonb_build_object('nursery_group_id',v_group,'hatched_count',p_count);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.flockvault_incubation_to_nursery(p_farm uuid,p_batch_id uuid,p_count integer,p_hatch_date text,p_group_name text) RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_ids uuid[];
BEGIN
 IF NOT public.is_farm_manager(p_farm) THEN RAISE EXCEPTION 'Manager access required'; END IF;
 SELECT array_agg(id) INTO v_ids FROM public.farm_records x WHERE farm_id=p_farm AND record_type='pen' AND nullif(payload->>'_fv_trashed_at','') IS NULL AND (lower(btrim(coalesce(payload->>'type','')))='brooder' OR lower(btrim(coalesce(payload->>'name',''))) IN ('hillbilly hatch house','hillbilly hatch house (brooder)'));
 IF coalesce(cardinality(v_ids),0)<>1 THEN RAISE EXCEPTION 'Refresh FlockVault and choose an active brooder'; END IF;
 RETURN public.flockvault_incubation_to_nursery(p_farm,p_batch_id,p_count,p_hatch_date,p_group_name,v_ids[1]);
END $$;
REVOKE EXECUTE ON FUNCTION public.flockvault_incubation_to_nursery(uuid,uuid,integer,text,text,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.flockvault_incubation_to_nursery(uuid,uuid,integer,text,text,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION fv_founder_private.reserve_on_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_slot fv_founder_private.slots%rowtype;
  v_code text:=btrim(coalesce(new.raw_user_meta_data->>'founding_code',''));
begin
  select * into v_slot from fv_founder_private.slots
    where invite_email=lower(btrim(new.email)) for update;
  if not found then
    raise exception 'Valid founding invitation required';
  end if;
  if v_slot.reserved_by is not null or v_slot.invite_expires_at<=now()
    or v_slot.invite_code_hash is null or char_length(v_code)<>64
    or v_slot.invite_code_hash<>sha256(convert_to(v_code,'UTF8')) then
    raise exception 'Valid founding invitation required';
  end if;
  update fv_founder_private.slots set reserved_by=new.id,reserved_at=now(),invite_code_hash=null where slot_no=v_slot.slot_no;
  new.raw_user_meta_data:=coalesce(new.raw_user_meta_data,'{}'::jsonb)-'founding_code';
  return new;
end $function$
;
NOTIFY pgrst, 'reload schema';
