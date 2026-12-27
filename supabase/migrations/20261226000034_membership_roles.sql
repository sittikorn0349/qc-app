-- 034 · Phase 0 security (P0-01, P0-02, P0-03, P0-12): who is a member, and who is an inspector.
-- NOT run on the live database until the owner approves. qc_schema() → 34. Safe to run again.
-- Before running it on a database with real people, run docs/PHASE0-ROLLOUT.md step 2 (who becomes a foreman).
--
-- 1. project_members.role is now derived from member_roles by the server, never written by the app. New base "inspector".
--      · a removed member keeps nothing: member_roles hangs on project_members and is deleted with it
--      · a member with no role is a foreman / headman / viewer, never silently an inspector
--      · results come from an inspector only, never from a PM (owner's decision 8-2)
-- 2. members are changed only by set_member_roles() (rank below your own, joined people, never the last PM), by an invite,
--    and by creating the project.
-- 3. an invite cannot bring back somebody who was removed after it was made, and dies with the member who made it.
-- 4. every security definer function: search_path = public, pg_temp, and closed to people who are not signed in,
--    except the few that public pages need.

-- ---------------------------------------------------------------------
-- 1. bases
-- ---------------------------------------------------------------------
alter table public.roles drop constraint if exists roles_base_check;
alter table public.roles add constraint roles_base_check check (base in ('pm','inspector','foreman','headman','viewer'));
alter table public.project_members drop constraint if exists project_members_role_check;
alter table public.project_members add constraint project_members_role_check check (role in ('pm','inspector','foreman','headman','viewer'));

create or replace function public.base_rank(r text) returns int language sql immutable set search_path = public, pg_temp as $$
  select case r when 'pm' then 5 when 'inspector' then 4 when 'foreman' then 3 when 'headman' then 2 when 'viewer' then 1 else 0 end $$;

-- who has to be looked at by a PM after this migration (docs/PHASE0-ROLLOUT.md). Filled once, below.
create table if not exists public.role_review (
  project_id  text not null references public.projects(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  was         text not null,
  now_role    text not null,
  reason      text not null,
  created_at  timestamptz not null default now(),
  primary key (project_id, user_id)
);
alter table public.role_review enable row level security;
revoke all on public.role_review from public, anon, authenticated;
grant select on public.role_review to authenticated;
drop policy if exists role_review_select on public.role_review;
create policy role_review_select on public.role_review for select to authenticated using (public.can_manage_project(project_id));

-- removed on purpose: an older invite does not let them back in
create table if not exists public.project_removals (
  project_id text not null references public.projects(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  removed_by uuid references auth.users(id) on delete set null,
  removed_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
alter table public.project_removals enable row level security;
revoke all on public.project_removals from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1a. existing data (before the triggers below exist)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_trigger where tgname = 'member_roles_sync') then return; end if;   -- ran before

  update public.roles set base = 'inspector' where id = 'qc';
  -- a role the company made itself on the foreman base and gave the recheck right is an inspector's role
  update public.roles set base = 'inspector' where not builtin and base = 'foreman' and 'ins_recheck' = any(perms);

  -- rights left behind by people who are no longer members
  delete from public.member_roles r
   where not exists (select 1 from public.project_members m where m.project_id = r.project_id and m.user_id = r.user_id);

  -- members with no role: up to now the server treated a "foreman" as a QC engineer. They get the lesser role and go on the list.
  insert into public.role_review(project_id, user_id, was, now_role, reason)
  select m.project_id, m.user_id, 'qc', 'foreman', 'no role was set; the app used to treat this person as an inspector'
    from public.project_members m
   where m.role = 'foreman' and not exists (select 1 from public.member_roles r where r.project_id = m.project_id and r.user_id = m.user_id)
  on conflict do nothing;
  insert into public.member_roles(project_id, user_id, role_id)
  select m.project_id, m.user_id, case m.role when 'pm' then 'pm' when 'foreman' then 'foreman' when 'headman' then 'headman' else 'everyone' end
    from public.project_members m
   where not exists (select 1 from public.member_roles r where r.project_id = m.project_id and r.user_id = m.user_id);

  -- the project role was written directly and says more than the person's roles: the roles win …
  insert into public.role_review(project_id, user_id, was, now_role, reason)
  select m.project_id, m.user_id, m.role, x.b, 'the project role was higher than the roles given'
    from public.project_members m
    cross join lateral (select r.base b from public.member_roles mr join public.roles r on r.id = mr.role_id
                         where mr.project_id = m.project_id and mr.user_id = m.user_id order by public.base_rank(r.base) desc limit 1) x
   where public.base_rank(m.role) > public.base_rank(x.b) and not (m.role = 'foreman' and x.b = 'inspector')
  on conflict do nothing;
  -- … but never leave a project without a PM
  insert into public.member_roles(project_id, user_id, role_id)
  select m.project_id, m.user_id, 'pm' from public.project_members m
   where m.role = 'pm' and not exists (select 1 from public.member_roles mr join public.roles r on r.id = mr.role_id
                                        where mr.project_id = m.project_id and r.base = 'pm')
  on conflict do nothing;
  update public.project_members m set role = coalesce((select r.base from public.member_roles mr join public.roles r on r.id = mr.role_id
      where mr.project_id = m.project_id and mr.user_id = m.user_id order by public.base_rank(r.base) desc limit 1), 'viewer');
end $$;

-- the built-in ranks. PM: manages, does not record results. Foreman: asks for inspections, reports fixes, updates progress.
update public.roles set perms = (select coalesce(array_agg(x), '{}') from unnest(perms) x where x not in ('ins_create','ins_edit_own','ins_recheck'))
 where id = 'pm';
update public.roles set perms = (select coalesce(array_agg(x), '{}') from unnest(perms) x
                                  where x not in ('ins_create','ins_edit_own','ins_recheck','ins_assign','ins_critical','req_answer'))
 where id = 'foreman';
update public.roles set perms = array_append(perms, 'ins_fix')    where id = 'foreman' and not ('ins_fix' = any(perms));
update public.roles set perms = array_append(perms, 'req_create') where id in ('foreman','qc') and not ('req_create' = any(perms));

-- "critical" used to be the PM's mark on the PM's own report. PMs write no reports now, so the inspector marks it.
update public.roles set perms = array_append(perms, 'ins_critical') where id = 'qc' and not ('ins_critical' = any(perms));

-- member_roles hangs on the membership
alter table public.member_roles drop constraint if exists member_roles_member_fk;
alter table public.member_roles add constraint member_roles_member_fk
  foreign key (project_id, user_id) references public.project_members(project_id, user_id) on delete cascade;

-- ---------------------------------------------------------------------
-- 1b. the project role follows member_roles
-- ---------------------------------------------------------------------
create or replace function public.member_base(p text, u uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select r.base from member_roles mr join roles r on r.id = mr.role_id
                    where mr.project_id = p and mr.user_id = u order by public.base_rank(r.base) desc limit 1), 'viewer') $$;

create or replace function public.member_default_role() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- every member has at least one role, so nobody's rights are ever guessed
  if not exists (select 1 from member_roles where project_id = new.project_id and user_id = new.user_id) then
    insert into member_roles(project_id, user_id, role_id)
    values (new.project_id, new.user_id, case new.role when 'pm' then 'pm' when 'inspector' then 'qc' when 'foreman' then 'foreman'
                                                       when 'headman' then 'headman' else 'everyone' end);
  end if;
  return null;
end $$;
drop trigger if exists project_members_default_role on public.project_members;
create trigger project_members_default_role after insert on public.project_members
  for each row execute function public.member_default_role();

create or replace function public.member_role_derived() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.role is distinct from old.role and new.role is distinct from public.member_base(new.project_id, new.user_id) then
    raise exception 'the project role follows member_roles: use set_member_roles()';
  end if;
  return new;
end $$;
drop trigger if exists project_members_role_derived on public.project_members;
create trigger project_members_role_derived before update of role on public.project_members
  for each row execute function public.member_role_derived();

create or replace function public.member_roles_sync() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare p text := coalesce(new.project_id, old.project_id); u uuid := coalesce(new.user_id, old.user_id); b text;
begin
  b := public.member_base(p, u);
  update project_members set role = b where project_id = p and user_id = u and role is distinct from b;
  return null;
end $$;
drop trigger if exists member_roles_sync on public.member_roles;
create trigger member_roles_sync after insert or update or delete on public.member_roles
  for each row execute function public.member_roles_sync();

create or replace function public.role_base_sync() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update project_members m set role = public.member_base(m.project_id, m.user_id)
   where exists (select 1 from member_roles mr where mr.role_id = new.id and mr.project_id = m.project_id and mr.user_id = m.user_id)
     and m.role is distinct from public.member_base(m.project_id, m.user_id);
  return null;
end $$;
drop trigger if exists roles_base_sync on public.roles;
create trigger roles_base_sync after update of base on public.roles for each row execute function public.role_base_sync();

-- ---------------------------------------------------------------------
-- 1c. rights = the roles of a member, nothing else
-- ---------------------------------------------------------------------
create or replace function public.user_roles(p text, u uuid) returns setof public.roles
language sql stable security definer set search_path = public, pg_temp as $$
  select r.* from project_members pm
    join member_roles m on m.project_id = pm.project_id and m.user_id = pm.user_id
    join roles r on r.id = m.role_id
   where pm.project_id = p and pm.user_id = u
  union
  select r.* from roles r where r.id = 'everyone' and exists (select 1 from project_members pm where pm.project_id = p and pm.user_id = u) $$;

-- an inspector: the only one who records results, rechecks, signs and releases a hold point. The project role is the highest
-- base of the person's roles and PM is above inspector, so whoever is a PM of the project is not its inspector.
create or replace function public.is_inspector(p text, u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from project_members where project_id = p and user_id = u and role = 'inspector') $$;

create or replace function public.can_create_inspection(p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$ select public.is_inspector(p) $$;

drop policy if exists requests_insert on public.inspection_requests;
create policy requests_insert on public.inspection_requests for insert to authenticated
  with check (requested_by = auth.uid() and coalesce(public.project_role(project_id) in ('pm','inspector','foreman'), false));

create or replace function public.set_project_zones(p text, z text[]) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (public.can_manage_project(p) or coalesce(public.project_role(p) in ('inspector','foreman'), false)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update projects set zones = coalesce((select array_agg(distinct btrim(x)) from unnest(z) x where btrim(x) <> ''), '{}')
   where id = p;
  return (select zones from projects where id = p);
end $$;

create or replace function public.transfer_inspection(p_insp text, p_new_owner uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare d inspections;
begin
  select * into d from inspections where id = p_insp for update;
  if not found then raise exception 'inspection not found'; end if;
  if auth.uid() is not null and coalesce(public.project_role(d.project_id) = 'pm', false) is false then
    raise exception 'only the project pm can transfer a document';
  end if;
  if not exists (select 1 from project_members where project_id = d.project_id and user_id = p_new_owner and role in ('pm','inspector')) then
    raise exception 'new owner must be a pm or inspector of the project';
  end if;
  update inspections set owner_id = p_new_owner where id = p_insp;
  insert into inspection_events(inspection_id, project_id, kind, from_value, to_value)
  values (d.id, d.project_id, 'transfer', d.owner_id::text, p_new_owner::text);
end $$;

-- a week's task can be given to a member only, and is answered by a member only
create or replace function public.guard_commitment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from plan_tasks t join project_members m on m.project_id = t.project_id where t.id = new.task_id and m.user_id = new.user_id) then
    raise exception 'the person must be a member of the project';
  end if;
  return new;
end $$;
drop trigger if exists plan_commitments_member on public.plan_commitments;
create trigger plan_commitments_member before insert or update of user_id on public.plan_commitments
  for each row execute function public.guard_commitment();

-- ---------------------------------------------------------------------
-- 2. members are changed through functions only
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.project_members from authenticated;
drop policy if exists members_insert on public.project_members;
drop policy if exists members_update on public.project_members;
drop policy if exists members_delete on public.project_members;

-- whoever creates a project is its first PM (the app used to add itself right after)
create or replace function public.project_first_pm() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null then
    insert into project_members(project_id, user_id, role, added_by) values (new.id, auth.uid(), 'pm', auth.uid()) on conflict do nothing;
  end if;
  return null;
end $$;
drop trigger if exists projects_first_pm on public.projects;
create trigger projects_first_pm after insert on public.projects for each row execute function public.project_first_pm();

create or replace function public.set_member_roles(p text, u uuid, role_ids text[]) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare mine int; theirs int; want int; b text; had_pm boolean; is_new boolean;
begin
  if not (public.is_org_admin() or public.has_perm(p, 'mem_manage')) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform 1 from projects where id = p for update;                       -- one change at a time, so two PMs cannot remove each other
  if not found then raise exception 'project not found'; end if;
  mine := case when public.is_org_admin() then 1000 else (select max(position) from public.user_roles(p, auth.uid())) end;
  theirs := coalesce((select max(position) from public.user_roles(p, u)), -1);
  want := coalesce((select max(position) from roles where id = any(role_ids)), -1);
  if theirs >= mine or want >= mine then raise exception 'can only manage roles below your own' using errcode = '42501'; end if;
  had_pm := exists (select 1 from project_members where project_id = p and role = 'pm');
  is_new := not exists (select 1 from project_members where project_id = p and user_id = u);

  if coalesce(array_length(role_ids, 1), 0) = 0 then
    delete from project_members where project_id = p and user_id = u;     -- the roles go with it
    update project_invites set revoked_at = now() where project_id = p and created_by = u and revoked_at is null;
    if not is_new then
      insert into project_removals(project_id, user_id, removed_by) values (p, u, auth.uid())
        on conflict (project_id, user_id) do update set removed_by = excluded.removed_by, removed_at = now();
    end if;
    b := null;
  else
    if is_new and not exists (select 1 from profiles where id = u and joined) then
      raise exception 'this person has not joined the company yet' using errcode = '42501';
    end if;
    select r.base into b from roles r where r.id = any(role_ids) order by public.base_rank(r.base) desc limit 1;
    if b is null then raise exception 'unknown role'; end if;
    insert into project_members(project_id, user_id, role, added_by) values (p, u, b, auth.uid()) on conflict (project_id, user_id) do nothing;
    insert into member_roles(project_id, user_id, role_id) select distinct p, u, x from unnest(role_ids) x on conflict do nothing;
    delete from member_roles where project_id = p and user_id = u and not (role_id = any(role_ids));
    if not exists (select 1 from public.user_roles(p, u) r where '*' = any(r.perms) or 'mem_manage' = any(r.perms)) then
      update project_invites i set revoked_at = now() where i.project_id = p and i.created_by = u and i.revoked_at is null
         and i.contractor_id is distinct from (select contractor_id from project_members where project_id = p and user_id = u);
    end if;
    delete from project_removals where project_id = p and user_id = u;
  end if;
  if had_pm and not exists (select 1 from project_members where project_id = p and role = 'pm') then
    raise exception 'a project needs at least one PM' using errcode = '23514';
  end if;
  insert into role_audit(project_id, action, target, detail)
  values (p, case when b is null then 'remove_member' else 'set_roles' end, u::text,
          case when b is null then '{}'::jsonb else jsonb_build_object('roles', role_ids, 'base', b) end);
  return b;
end $$;

-- ---------------------------------------------------------------------
-- 3. invites
-- ---------------------------------------------------------------------
create or replace function public.accept_invite(t text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare i record;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into i from project_invites where token = t for update;
  if not found or i.revoked_at is not null or i.expires_at <= now() or i.uses >= i.max_uses then raise exception 'invite not valid'; end if;
  if exists (select 1 from project_members where project_id = i.project_id and user_id = auth.uid()) then return i.project_id; end if;
  if exists (select 1 from project_removals where project_id = i.project_id and user_id = auth.uid() and removed_at >= i.created_at) then
    raise exception 'invite not valid: you were removed from this project, ask the PM for a new invite' using errcode = '42501';
  end if;
  update profiles set joined = true where id = auth.uid();
  -- the member's role row is written by the project_members trigger (foreman → foreman, never an inspector)
  insert into project_members(project_id, user_id, role, added_by, contractor_id) values (i.project_id, auth.uid(), i.base_role, i.created_by, i.contractor_id);
  delete from project_removals where project_id = i.project_id and user_id = auth.uid();
  update project_invites set uses = uses + 1 where token = t;
  return i.project_id;
end $$;

-- an invite can be revoked, never brought back; its maker must still be a member
drop policy if exists invites_select on public.project_invites;
create policy invites_select on public.project_invites for select to authenticated
  using ((created_by = auth.uid() and public.is_member(project_id)) or public.has_perm(project_id, 'mem_manage'));
drop policy if exists invites_revoke on public.project_invites;
create policy invites_revoke on public.project_invites for update to authenticated
  using ((created_by = auth.uid() and public.is_member(project_id)) or public.has_perm(project_id, 'mem_manage'))
  with check (revoked_at is not null);

-- ---------------------------------------------------------------------
-- 4. functions: safe search_path, and nothing for people who are not signed in
-- ---------------------------------------------------------------------
-- called again at the end of every later migration that adds functions; not callable by the app
create or replace function public.harden_functions() returns void
language plpgsql set search_path = public, pg_temp as $$
declare
  -- called by other functions, triggers, cron or the Edge Function (service_role), never by the app
  internal text[] := array['harden_functions','user_roles','member_base','inspection_sha','sign_apply','sign_summary','task_hold_blockers',
    'claim_notifications','finish_notifications','line_link_complete','kick_line_notify','notify_users','perm_holders','person_name',
    'claim_recalc','log_doc_event','must_be_member','next_doc_no','project_actual_pct','project_pm_ids','row_firm','snapshot_all_progress',
    'snapshot_progress','submittal_notify_reviewers','tasks_in_project','queue_cylinder_reminders','queue_equipment_reminders','queue_escalations',
    'queue_inspection_reminders','queue_overdue_digest'];
  f record; svc boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for f in select p.oid, p.oid::regprocedure::text sig, p.proname, p.prorettype = 'trigger'::regtype trg, p.prosecdef,
                  has_function_privilege('authenticated', p.oid, 'execute') auth_ok
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    if f.prosecdef then execute format('alter function %s set search_path = public, pg_temp', f.sig); end if;
    if f.proname in ('invite_info','sign_request_info','submit_signature','warranty_info','report_warranty_defect','verify_seal','qc_schema') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
      continue;
    end if;
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.trg or f.proname = any(internal) then
      execute format('revoke execute on function %s from authenticated', f.sig);
    elsif f.auth_ok then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    if svc then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;

alter default privileges in schema public revoke execute on functions from anon;

create or replace function public.qc_schema() returns int language sql immutable as $$ select 34 $$;
select public.harden_functions();
