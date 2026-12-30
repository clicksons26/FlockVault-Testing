-- Private appearance and overview layout only.
begin;
create table public.fv_dashboard_preferences (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 theme text not null default 'forest' check (theme in ('forest','copper','slate','blue','lavender','rose','custom')),
 accent text not null default '#345d43' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
 density text not null default 'comfortable' check (density in ('comfortable','compact')),
 farm_order text[] not null default array['chores','hatches','projects']::text[],
 private_order text[] not null default array['appointments','tasks','bills']::text[],
 hidden_cards text[] not null default '{}'::text[],
 version integer not null default 1 check (version>=1),
 updated_at timestamptz not null default now(),
 check (cardinality(farm_order)=3 and array_position(farm_order,null) is null and farm_order @> array['chores','hatches','projects']::text[] and farm_order <@ array['chores','hatches','projects']::text[]),
 check (cardinality(private_order)=3 and array_position(private_order,null) is null and private_order @> array['appointments','tasks','bills']::text[] and private_order <@ array['appointments','tasks','bills']::text[]),
 check (cardinality(hidden_cards)<=6 and array_position(hidden_cards,null) is null and hidden_cards <@ array['chores','hatches','projects','appointments','tasks','bills']::text[])
);
alter table public.fv_dashboard_preferences enable row level security;
revoke all on public.fv_dashboard_preferences from public,anon,authenticated;
grant select,insert on public.fv_dashboard_preferences to authenticated;
grant update(theme,accent,density,farm_order,private_order,hidden_cards,version,updated_at) on public.fv_dashboard_preferences to authenticated;
create policy fv_dash_read_own on public.fv_dashboard_preferences for select to authenticated using ((select auth.uid())=user_id);
create policy fv_dash_create_own on public.fv_dashboard_preferences for insert to authenticated with check ((select auth.uid())=user_id);
create policy fv_dash_update_own on public.fv_dashboard_preferences for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;
