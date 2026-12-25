-- 048 (W10): record which version of each policy a user accepted. The app asks again when a version changes.
-- Additive only. qc_schema() → 48.
create table if not exists public.policy_consents (
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  doc         text not null check (doc in ('privacy','terms')),
  version     text not null check (length(version) between 1 and 20),
  accepted_at timestamptz not null default now(),
  primary key (user_id, doc, version)
);
alter table public.policy_consents enable row level security;
drop policy if exists consents_own_select on public.policy_consents;
create policy consents_own_select on public.policy_consents for select to authenticated using (user_id = auth.uid());
drop policy if exists consents_own_insert on public.policy_consents;
create policy consents_own_insert on public.policy_consents for insert to authenticated with check (user_id = auth.uid());
-- no update / delete: a consent is a record of what happened
grant select, insert on public.policy_consents to authenticated;

-- never lowers the number, whatever order the later files are run in; harden_functions() comes from 034
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''',
  greatest(public.qc_schema(), 48)); end $$;
select public.harden_functions();
