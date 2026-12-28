-- 048 · who accepted which version of the privacy policy and the terms (W10). The app asks again when a version changes.
-- Needs 047.
create table if not exists public.policy_consents (
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  doc         text not null check (doc in ('privacy','terms')),
  version     text not null check (length(version) between 1 and 20),
  accepted_at timestamptz not null default now(),
  primary key (user_id, doc, version)
);
alter table public.policy_consents enable row level security;
drop policy if exists consents_own_select on public.policy_consents;
create policy consents_own_select on public.policy_consents for select to authenticated using (user_id = auth.uid() or public.is_org_admin());
revoke insert, update, delete, truncate on public.policy_consents from anon, authenticated;   -- a record of what happened, by the server's clock
create or replace function public.accept_policies(p_privacy text, p_terms text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  insert into policy_consents(user_id, doc, version) values (auth.uid(), 'privacy', p_privacy), (auth.uid(), 'terms', p_terms) on conflict do nothing;
end $$;

select public.harden_functions();
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''', greatest(public.qc_schema(), 48)); end $$;
