begin;
alter table public.fv_dashboard_preferences add column weekly_sections text[] not null default array['eggs','hatches','feed','finance','chores']::text[];
alter table public.fv_dashboard_preferences add constraint fv_dashboard_weekly_sections_valid check (cardinality(weekly_sections)<=5 and coalesce(array_ndims(weekly_sections),1)=1 and array_position(weekly_sections,null) is null and weekly_sections <@ array['eggs','hatches','feed','finance','chores']::text[]
 and cardinality(array_positions(weekly_sections,'eggs'))<=1
 and cardinality(array_positions(weekly_sections,'hatches'))<=1
 and cardinality(array_positions(weekly_sections,'feed'))<=1
 and cardinality(array_positions(weekly_sections,'finance'))<=1
 and cardinality(array_positions(weekly_sections,'chores'))<=1);
grant update(weekly_sections) on public.fv_dashboard_preferences to authenticated;
commit;