-- Phase 56.3.1: BETA-only authenticated, rate-limited, one-shot push test.
-- No farm data, device endpoint, or scheduled reminder is persisted.
create table public.fv_push_test_key (
 id boolean primary key default true check (id),
 public_key text not null check (length(public_key)=87),
 private_key text not null check (length(private_key)=43),
 created_at timestamptz not null default now()
);
alter table public.fv_push_test_key enable row level security;
revoke all on public.fv_push_test_key from public,anon,authenticated;
grant select,insert on public.fv_push_test_key to service_role;
create table public.fv_push_test_attempt (
 user_id uuid primary key references auth.users(id) on delete cascade,
 request_id uuid not null,
 requested_at timestamptz not null default now(),
 state text not null check (state in ('queued','accepted','expired','failed'))
);
alter table public.fv_push_test_attempt enable row level security;
revoke all on public.fv_push_test_attempt from public,anon,authenticated;
grant select,insert,update on public.fv_push_test_attempt to service_role;
create function public.fv_claim_push_test(p_user_id uuid,p_request_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 insert into public.fv_push_test_attempt(user_id,request_id,requested_at,state)
 values(p_user_id,p_request_id,now(),'queued')
 on conflict(user_id) do update set request_id=excluded.request_id,requested_at=excluded.requested_at,state='queued'
 where fv_push_test_attempt.requested_at <= now()-interval '2 minutes';
 get diagnostics n = row_count;
 return n=1;
end;
$$;
revoke all on function public.fv_claim_push_test(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fv_claim_push_test(uuid,uuid) to service_role;
