-- Synthetic PostgreSQL 17 QA baseline. Schema definitions only, no user data,
-- secrets, project connections, auth sessions or real farms.
-- Used only on an empty disposable CI service database.
begin;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable set search_path='' as $$
select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''), nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create table public.farms (
  id uuid default gen_random_uuid() not null,
  name text not null,
  created_by uuid not null,
  created_at timestamp with time zone default now() not null
);
create table public.farm_members (
  farm_id uuid not null,
  user_id uuid not null,
  role text not null,
  joined_at timestamp with time zone default now() not null
);
create table public.farm_records (
  id uuid default gen_random_uuid() not null,
  farm_id uuid not null,
  record_type text not null,
  payload jsonb default '{}'::jsonb not null,
  created_by uuid default auth.uid() not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);
alter table public.farms add constraint farms_pkey PRIMARY KEY (id);
alter table public.farm_members add constraint farm_members_pkey PRIMARY KEY (farm_id, user_id);
alter table public.farm_records add constraint farm_records_pkey PRIMARY KEY (id);
alter table public.farms add constraint farms_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
alter table public.farms add constraint farms_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 120)));
alter table public.farm_members add constraint farm_members_farm_id_fkey FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE;
alter table public.farm_members add constraint farm_members_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'manager'::text, 'member'::text])));
alter table public.farm_members add constraint farm_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.farm_records add constraint farm_records_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
alter table public.farm_records add constraint farm_records_farm_id_fkey FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE;
alter table public.farm_records add constraint farm_records_payload_check CHECK ((jsonb_typeof(payload) = 'object'::text));
alter table public.farm_records add constraint farm_records_record_type_check CHECK ((record_type = ANY (ARRAY['bird'::text, 'pen'::text, 'egg'::text, 'breeding'::text, 'hatch'::text, 'loss'::text, 'sale'::text, 'expense'::text, 'feed'::text, 'health'::text, 'broody'::text, 'chore'::text, 'photo'::text])));
CREATE OR REPLACE FUNCTION public.flockvault_record_bird_sale(p_farm uuid, p_sale jsonb, p_bird_ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
 v_sale_id uuid;
 v_count integer;
 v_quantity integer;
 v_id uuid;
 v_bird public.farm_records%ROWTYPE;
 v_history jsonb;
 v_previous_pen jsonb;
 v_status text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_farm_manager(p_farm) THEN
  RAISE EXCEPTION 'Farm manager access required';
 END IF;
 IF p_sale IS NULL OR p_sale->>'is_test' IS DISTINCT FROM 'false' OR p_sale->>'sales_vault' IS DISTINCT FROM 'true' THEN
  RAISE EXCEPTION 'Only actual FlockVault sales allowed';
 END IF;
 IF p_sale->>'sale_type' NOT IN ('single','group') THEN
  RAISE EXCEPTION 'Only bird sales may update inventory';
 END IF;
 IF coalesce(p_sale->>'sale_date','') !~ '^\d{4}-\d{2}-\d{2}$'
    OR length(trim(coalesce(p_sale->>'description','')))=0
    OR coalesce(p_sale->>'amount_cents','') !~ '^[1-9][0-9]{0,14}$'
    OR coalesce(p_sale->>'quantity','') !~ '^[1-9][0-9]{0,5}$' THEN
  RAISE EXCEPTION 'Invalid sale date, description, amount, or quantity';
 END IF;
 -- Validate calendar date, including leap days, without accepting rollover.
 BEGIN
  IF to_char(to_date(p_sale->>'sale_date','YYYY-MM-DD'),'YYYY-MM-DD') <> p_sale->>'sale_date' THEN
   RAISE EXCEPTION 'Invalid calendar date';
  END IF;
 EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
  RAISE EXCEPTION 'Invalid calendar date';
 END;
 v_quantity := (p_sale->>'quantity')::integer;
 v_count := coalesce(array_length(p_bird_ids,1),0);
 IF v_count < 1 OR v_count > 500 OR v_count > v_quantity THEN
  RAISE EXCEPTION 'Invalid bird selection';
 END IF;
 IF EXISTS(SELECT 1 FROM unnest(p_bird_ids) AS x WHERE x IS NULL)
    OR (SELECT count(DISTINCT x) FROM unnest(p_bird_ids) AS x) <> v_count THEN
  RAISE EXCEPTION 'Duplicate or null bird IDs';
 END IF;
 IF p_sale->>'sale_type'='single' AND (v_count<>1 OR v_quantity<>1) THEN
  RAISE EXCEPTION 'Individual sale must have exactly one bird';
 END IF;
 -- Lock in stable order to prevent concurrent double sales.
 FOR v_id IN SELECT DISTINCT x FROM unnest(p_bird_ids) AS x ORDER BY x LOOP
  SELECT * INTO v_bird FROM public.farm_records
   WHERE id=v_id AND farm_id=p_farm AND record_type='bird' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selected bird not found in this farm'; END IF;
  v_status := lower(trim(coalesce(nullif(v_bird.payload->>'status',''),v_bird.payload->>'bird_status','')));
  IF v_status NOT IN ('','active','available','in flock','in_flock')
     OR lower(coalesce(v_bird.payload->>'bird_status',''))='sold'
     OR lower(coalesce(v_bird.payload->>'status',''))='sold'
     OR v_bird.payload->>'sold'='true' THEN
   RAISE EXCEPTION 'Selected bird is sold or not eligible for sale';
  END IF;
 END LOOP;
 INSERT INTO public.farm_records(farm_id,record_type,payload,created_by)
  VALUES(p_farm,'sale',p_sale,auth.uid()) RETURNING id INTO v_sale_id;
 FOR v_id IN SELECT DISTINCT x FROM unnest(p_bird_ids) AS x ORDER BY x LOOP
  SELECT * INTO v_bird FROM public.farm_records WHERE id=v_id AND farm_id=p_farm AND record_type='bird' FOR UPDATE;
  v_previous_pen := v_bird.payload->'pen';
  v_history := CASE WHEN jsonb_typeof(v_bird.payload->'sale_history')='array' THEN v_bird.payload->'sale_history' ELSE '[]'::jsonb END;
  UPDATE public.farm_records SET
   payload=jsonb_set(jsonb_set(jsonb_set(jsonb_set(v_bird.payload,
    '{sale_history}',v_history || jsonb_build_array(jsonb_build_object(
     'sale_record_id',v_sale_id,'sale_date',p_sale->>'sale_date',
     'previous_pen',v_previous_pen,'recorded_at',now()))),
    '{status}','"sold"'::jsonb),'{sold}','true'::jsonb),'{pen}','null'::jsonb),
   updated_at=now()
   WHERE id=v_id AND farm_id=p_farm;
 END LOOP;
 RETURN v_sale_id;
END $function$;
CREATE OR REPLACE FUNCTION public.flockvault_void_sale(p_farm uuid, p_sale_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
 v_sale public.farm_records%ROWTYPE;
 v_bird public.farm_records%ROWTYPE;
 v_id uuid;
 v_ids uuid[];
 v_hist jsonb;
 v_last jsonb;
 v_previous_pen jsonb;
 v_count integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_farm_manager(p_farm) THEN
  RAISE EXCEPTION 'Farm manager access required';
 END IF;
 SELECT * INTO v_sale FROM public.farm_records
  WHERE id=p_sale_id AND farm_id=p_farm AND record_type='sale' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Sale not found in your farm'; END IF;
 IF v_sale.payload->>'sales_vault' IS DISTINCT FROM 'true'
    OR v_sale.payload->>'is_test' IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Only actual FlockVault Sales Vault sales may be voided';
 END IF;
 IF v_sale.payload->>'voided'='true' THEN RAISE EXCEPTION 'Sale already voided'; END IF;
 IF v_sale.payload ? 'bird_record_ids' AND jsonb_typeof(v_sale.payload->'bird_record_ids') <> 'array' THEN
  RAISE EXCEPTION 'Invalid linked bird list';
 END IF;
 SELECT coalesce(array_agg(value::uuid ORDER BY value),ARRAY[]::uuid[])
  INTO v_ids FROM jsonb_array_elements_text(coalesce(v_sale.payload->'bird_record_ids','[]'::jsonb)) AS t(value);
 v_count:=coalesce(array_length(v_ids,1),0);
 IF v_count>500 OR (SELECT count(DISTINCT x) FROM unnest(v_ids) AS x)<>v_count THEN
  RAISE EXCEPTION 'Invalid or duplicate linked birds';
 END IF;
 -- Lock in stable order, and reject reversals if the bird's status or latest sale history changed.
 FOR v_id IN SELECT x FROM unnest(v_ids) AS x ORDER BY x LOOP
  SELECT * INTO v_bird FROM public.farm_records
   WHERE id=v_id AND farm_id=p_farm AND record_type='bird' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Linked bird record missing'; END IF;
  v_hist:=v_bird.payload->'sale_history';
  IF jsonb_typeof(v_hist)<>'array' OR jsonb_array_length(v_hist)=0 THEN
   RAISE EXCEPTION 'Bird sale history missing; cannot safely restore';
  END IF;
  v_last:=v_hist->(jsonb_array_length(v_hist)-1);
  IF v_last->>'sale_record_id' IS DISTINCT FROM p_sale_id::text
    OR lower(coalesce(v_bird.payload->>'status',''))<>'sold'
    OR v_bird.payload->>'sold' IS DISTINCT FROM 'true'
    OR (v_bird.payload->'pen' IS NOT NULL AND v_bird.payload->'pen'<>'null'::jsonb) THEN
   RAISE EXCEPTION 'Bird changed since sale; review manually before reversal';
  END IF;
 END LOOP;
 FOR v_id IN SELECT x FROM unnest(v_ids) AS x ORDER BY x LOOP
  SELECT * INTO v_bird FROM public.farm_records
   WHERE id=v_id AND farm_id=p_farm AND record_type='bird' FOR UPDATE;
  v_hist:=v_bird.payload->'sale_history';
  v_last:=v_hist->(jsonb_array_length(v_hist)-1);
  v_previous_pen:=coalesce(v_last->'previous_pen','null'::jsonb);
  UPDATE public.farm_records SET payload=
   jsonb_set(jsonb_set(jsonb_set(jsonb_set(v_bird.payload,
    '{pen}',v_previous_pen),'{status}','"active"'::jsonb),
    '{sold}','false'::jsonb),'{sale_history}',
    jsonb_set(v_hist,ARRAY[(jsonb_array_length(v_hist)-1)::text],
     v_last||jsonb_build_object('voided',true,'voided_at',now(),'voided_by',auth.uid()))),
   updated_at=now()
   WHERE id=v_id AND farm_id=p_farm;
 END LOOP;
 UPDATE public.farm_records SET payload=payload||jsonb_build_object(
  'voided',true,'voided_at',now(),'voided_by',auth.uid()),updated_at=now()
  WHERE id=p_sale_id AND farm_id=p_farm;
 RETURN p_sale_id;
END $function$;
CREATE OR REPLACE FUNCTION public.is_farm_manager(p_farm uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists(select 1 from public.farm_members
 where farm_id=p_farm and user_id=(select auth.uid()) and role in ('owner','manager')) $function$;
CREATE OR REPLACE FUNCTION public.is_farm_member(p_farm uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists(select 1 from public.farm_members
 where farm_id=p_farm and user_id=(select auth.uid())) $function$;
CREATE OR REPLACE FUNCTION public.fv51_lock_farm_records()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            NEW.farm_id::text, 5100
        )
    );

    RETURN NEW;
END;
$function$;
CREATE TRIGGER aa_fv51_lock_farm_records BEFORE INSERT OR UPDATE ON public.farm_records FOR EACH ROW EXECUTE FUNCTION fv51_lock_farm_records();
CREATE OR REPLACE FUNCTION public.fv51_guard_housing_trash()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
    IF OLD.record_type = 'pen'
       AND OLD.payload->>'_fv_trashed_at' IS NULL
       AND NEW.payload->>'_fv_trashed_at' IS NOT NULL
    THEN
        IF EXISTS (
            SELECT 1
            FROM public.farm_records r
            WHERE r.farm_id = OLD.farm_id
              AND r.id <> OLD.id
              AND EXISTS (
                  SELECT 1
                  FROM jsonb_path_query(
                      r.payload,
                      'strict $.** ? (@.type() == "string")'
                  ) AS v(value)
                  WHERE lower(trim(v.value #>> '{}')) IN (
                      lower(OLD.id::text),
                      lower(trim(OLD.payload->>'id')),
                      lower(trim(OLD.payload->>'name'))
                  )
              )
        ) THEN
            RAISE EXCEPTION
                'Housing is protected because linked farm records exist.';
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;
CREATE TRIGGER fv51_guard_housing_trash BEFORE UPDATE ON public.farm_records FOR EACH ROW EXECUTE FUNCTION fv51_guard_housing_trash();
CREATE OR REPLACE FUNCTION public.fv51_guard_trashed_assignment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
    IF NEW.record_type <> 'pen' THEN
        IF EXISTS (
            SELECT 1
            FROM public.farm_records p
            CROSS JOIN LATERAL jsonb_path_query(
                NEW.payload,
                'strict $.** ? (@.type() == "string")'
            ) AS v(value)
            WHERE p.farm_id = NEW.farm_id
              AND p.record_type = 'pen'
              AND p.payload->>'_fv_trashed_at' IS NOT NULL
              AND lower(trim(v.value #>> '{}')) IN (
                  lower(p.id::text),
                  lower(trim(p.payload->>'id')),
                  lower(trim(p.payload->>'name'))
              )
        ) THEN
            RAISE EXCEPTION
                'Cannot assign records to trashed housing. Restore housing first.';
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;
CREATE TRIGGER fv51_guard_trashed_assignment BEFORE INSERT OR UPDATE ON public.farm_records FOR EACH ROW EXECUTE FUNCTION fv51_guard_trashed_assignment();
CREATE OR REPLACE FUNCTION public.guard_farm_record_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.farm_id is distinct from old.farm_id or new.created_by is distinct from old.created_by then
    raise exception 'Cannot reassign a record to another farm or creator';
  end if;
  new.updated_at=now();
  return new;
end; $function$;
CREATE TRIGGER guard_farm_record BEFORE UPDATE ON public.farm_records FOR EACH ROW EXECUTE FUNCTION guard_farm_record_update();
alter table public.farms enable row level security;
alter table public.farm_members enable row level security;
alter table public.farm_records enable row level security;
create policy "Read memberships for shared farms" on public.farm_members for select to authenticated using (is_farm_member(farm_id));
create policy "Add farm records" on public.farm_records for insert to authenticated with check ((is_farm_member(farm_id) AND (created_by = ( SELECT auth.uid() AS uid)) AND (is_farm_manager(farm_id) OR (record_type = ANY (ARRAY['chore'::text, 'feed'::text, 'egg'::text])))));
create policy "Edit farm records" on public.farm_records for update to authenticated using (is_farm_manager(farm_id)) with check (is_farm_manager(farm_id));
create policy "Read farm records" on public.farm_records for select to authenticated using ((is_farm_member(farm_id) AND ((record_type <> ALL (ARRAY['sale'::text, 'expense'::text])) OR is_farm_manager(farm_id))));
create policy "Read member farms" on public.farms for select to authenticated using (is_farm_member(id));
revoke all on public.farms,public.farm_members,public.farm_records from public,anon,authenticated;
grant select on public.farms,public.farm_members,public.farm_records to authenticated;
grant insert,update on public.farm_records to authenticated;
revoke all on function public.flockvault_record_bird_sale(uuid,jsonb,uuid[]), public.flockvault_void_sale(uuid,uuid) from public,anon,authenticated;
grant execute on function public.flockvault_record_bird_sale(uuid,jsonb,uuid[]), public.flockvault_void_sale(uuid,uuid) to authenticated;
-- Synthetic IDs, never from any real account.
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000011'),('00000000-0000-4000-8000-000000000012'),('00000000-0000-4000-8000-000000000013');
insert into public.farms(id,name,created_by) values
('00000000-0000-4000-8000-000000000001','Synthetic QA Farm A','00000000-0000-4000-8000-000000000011'),
('00000000-0000-4000-8000-000000000002','Synthetic QA Farm B','00000000-0000-4000-8000-000000000012');
insert into public.farm_members(farm_id,user_id,role) values
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','owner'),
('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000012','owner'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013','member');
insert into public.farm_records(id,farm_id,record_type,payload,created_by) values
('00000000-0000-4000-8000-000000000099','00000000-0000-4000-8000-000000000002','bird','{"name":"Synthetic other farm bird","status":"active","sold":false}','00000000-0000-4000-8000-000000000012');
commit;
