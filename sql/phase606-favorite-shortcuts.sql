-- Add only account-private favorites. Existing preference columns stay intact.
begin;
alter table public.fv_dashboard_preferences add column favorites text[] not null default array['eggs','incubators','chores','flock']::text[];
alter table public.fv_dashboard_preferences add constraint fv_dashboard_favorites_valid check (
 cardinality(favorites)<=8 and coalesce(array_ndims(favorites),1)=1 and array_position(favorites,null) is null
 and favorites <@ array['eggs','incubators','chores','flock','batches','nursery','calendar','quicklog','profiles','register','breeding','feed','tasks','sales','pets','projects','personal','household','notifications']::text[]
 and cardinality(array_positions(favorites,'eggs'))<=1
 and cardinality(array_positions(favorites,'incubators'))<=1
 and cardinality(array_positions(favorites,'chores'))<=1
 and cardinality(array_positions(favorites,'flock'))<=1
 and cardinality(array_positions(favorites,'batches'))<=1
 and cardinality(array_positions(favorites,'nursery'))<=1
 and cardinality(array_positions(favorites,'calendar'))<=1
 and cardinality(array_positions(favorites,'quicklog'))<=1
 and cardinality(array_positions(favorites,'profiles'))<=1
 and cardinality(array_positions(favorites,'register'))<=1
 and cardinality(array_positions(favorites,'breeding'))<=1
 and cardinality(array_positions(favorites,'feed'))<=1
 and cardinality(array_positions(favorites,'tasks'))<=1
 and cardinality(array_positions(favorites,'sales'))<=1
 and cardinality(array_positions(favorites,'pets'))<=1
 and cardinality(array_positions(favorites,'projects'))<=1
 and cardinality(array_positions(favorites,'personal'))<=1
 and cardinality(array_positions(favorites,'household'))<=1
 and cardinality(array_positions(favorites,'notifications'))<=1
);
grant update(favorites) on public.fv_dashboard_preferences to authenticated;
commit;