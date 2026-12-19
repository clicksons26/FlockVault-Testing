-- Phase 56.2: private companion photos. No existing farm records are changed.
begin;
create table public.fv_family_photos (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 subject_id uuid not null,
 subject_kind text not null check(subject_kind in ('pet','puppy')),
 storage_path text not null unique,
 caption text not null default '' check(length(caption)<=300),
 photo_date date,
 archived_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(storage_path = user_id::text || '/' || subject_id::text || '/' || id::text || '.jpg'),
 foreign key(subject_id,user_id,subject_kind) references public.fv_family_records(id,user_id,kind) on delete no action
);
create index fv_family_photos_owner_subject_idx on public.fv_family_photos(user_id,subject_id,created_at desc);
alter table public.fv_family_photos enable row level security;
revoke all on public.fv_family_photos from public,anon,authenticated;
grant select,insert on public.fv_family_photos to authenticated;
grant update(caption,photo_date,archived_at,updated_at) on public.fv_family_photos to authenticated;
create policy fv_family_photos_select_own on public.fv_family_photos for select to authenticated using ((select auth.uid())=user_id);
create policy fv_family_photos_insert_own on public.fv_family_photos for insert to authenticated with check ((select auth.uid())=user_id);
create policy fv_family_photos_update_own on public.fv_family_photos for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('fv-family-private-photos','fv-family-private-photos',false,5242880,array['image/jpeg']);
create policy fv_family_private_photos_read on storage.objects for select to authenticated
 using (bucket_id='fv-family-private-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy fv_family_private_photos_insert on storage.objects for insert to authenticated
 with check (bucket_id='fv-family-private-photos'
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and array_length(storage.foldername(name),1)=2
 and storage.filename(name) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
 and exists(select 1 from public.fv_family_records r
   where r.user_id=(select auth.uid()) and r.id::text=(storage.foldername(name))[2]
     and r.kind in ('pet','puppy') and r.archived_at is null));
-- Allow cleanup only for an unsuccessful upload with no associated metadata.
create policy fv_family_private_photos_cleanup on storage.objects for delete to authenticated
 using (bucket_id='fv-family-private-photos'
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and not exists(select 1 from public.fv_family_photos p where p.storage_path=storage.objects.name and p.user_id=(select auth.uid())));
commit;
