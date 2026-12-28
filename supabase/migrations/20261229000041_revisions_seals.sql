-- 041 · revisions of signed reports and evidence seals (work order P1-01, P1-02, P1-09). NOT run on the live database until the
-- owner approves. Safe to run again. Needs 036–038. (No 039: the revisions planned there are here, 040 was ready first.)
--
--   · a revision (R1) is tied to its original on the server. Its defects are the SAME defects, with their whole state: a point closed in
--     the original stays closed, an open one goes on in R1 and stops counting in the original.
--   · the original counts as replaced when R1 is SIGNED, not when somebody starts writing it. One original has one signed revision.
--   · a new report that took over defects and goes to the bin hands them back to the report they came from.
--   · a point reported fixed stays "reported fixed" when it goes on in a follow-up report.
--   · every inspector signature makes a seal: a code (QR on the PDF) that anyone can check without an account. It is made by the
--     server only, holds what was signed, and is never changed. The page shows no photos and no details of the defects.
--   · an evidence file (all rounds of one hold point) gets a code of its own.

-- ---------------------------------------------------------------------
-- 1. revisions
-- ---------------------------------------------------------------------
alter table public.inspections
  add column if not exists revision_of   text references public.inspections(id) on delete set null,
  add column if not exists rev_no        int not null default 0,
  add column if not exists superseded_by text references public.inspections(id) on delete set null,
  add column if not exists superseded_at timestamptz;
create index if not exists inspections_revision_of on public.inspections(revision_of) where revision_of is not null;

-- "ac": after the direct-write rules and the bin. The columns belong to the server; the app says meta.revOf when it makes the revision.
create or replace function public.inspection_revision() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare o inspections;
begin
  if tg_op = 'UPDATE' then
    if auth.uid() is not null and pg_trigger_depth() < 2 then
      new.revision_of := old.revision_of; new.rev_no := old.rev_no; new.superseded_by := old.superseded_by; new.superseded_at := old.superseded_at;
    end if;
    return new;
  end if;
  new.revision_of := null; new.rev_no := 0; new.superseded_by := null; new.superseded_at := null;
  if coalesce(new.meta ->> 'revOf', '') = '' then return new; end if;
  select * into o from inspections where id = new.meta ->> 'revOf' and project_id = new.project_id;
  if found and o.id <> new.id and o.signed_at is not null then new.revision_of := o.id; new.rev_no := o.rev_no + 1; end if;
  return new;
end $$;
drop trigger if exists ac_inspection_revision on public.inspections;
create trigger ac_inspection_revision before insert or update on public.inspections for each row execute function public.inspection_revision();

create or replace function public.item_workflow() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid  uuid := auth.uid();                                   -- null = SQL editor / service role
  old_status text := case when tg_op = 'UPDATE' then old.status end;
  old_rres   text := case when tg_op = 'UPDATE' then old.rres end;
  src  inspection_items;
  z    text;
  rev  boolean;
  keep boolean := false;                                    -- the state comes from the same defect elsewhere: nobody makes a transition here
begin
  select project_id into new.project_id from inspections where id = new.inspection_id;
  if new.project_id is null then
    raise exception 'inspection % not found', new.inspection_id;
  end if;
  if tg_op = 'UPDATE' and new.inspection_id is distinct from old.inspection_id then
    raise exception 'an item cannot move to another report';
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(uid, new.updated_by);
  -- identity of the defect
  if tg_op = 'INSERT' then
    new.defect_id := coalesce(new.defect_id, new.id);
    new.carried_to := null;
    if new.carried_from is not null then
      select * into src from inspection_items where id = new.carried_from for update;
      rev := found and exists (select 1 from inspections where id = new.inspection_id and revision_of = src.inspection_id);
      if src.id is null or src.project_id is distinct from new.project_id then
        new.carried_from := null;                       -- unknown source: a plain new item
      elsif src.res not in ('fix','bad') or src.status = 'carried' or (src.status = 'approved' and not rev) then
        new.carried_from := null;   -- already carried or closed: kept as a plain new item (never block a sync)
      elsif uid is not null and not (public.is_inspector(new.project_id) and
              (public.has_perm(new.project_id, 'ins_recheck') or public.is_inspection_owner(src.inspection_id))) then
        new.carried_from := null;   -- may not take over somebody else's defect
      else
        new.defect_id := src.defect_id;
        new.round     := src.round + case when rev then 0 else 1 end;    -- a revision is the same inspection
        new.res       := src.res;                       -- the same open defect, not a new result
        new.rres := ''; new.rnote := ''; new.rdate := ''; new.rchk_at := null; new.rchk_by := null; new.status := null;
        new.assignee_id := coalesce(new.assignee_id, src.assignee_id);
        new.due_date    := coalesce(new.due_date, src.due_date);
        -- reported fixed and not looked at yet: still so in the newer report. A revision takes over the whole state.
        if src.status = 'fixed' or rev then
          keep := true;
          new.assignee_id := src.assignee_id; new.due_date := src.due_date;
          new.status := src.status; new.fixed_at := src.fixed_at; new.fixed_by := src.fixed_by; new.fixed_note := src.fixed_note;
          if rev then
            new.rres := src.rres; new.rnote := src.rnote; new.rdate := src.rdate; new.rchk_at := src.rchk_at; new.rchk_by := src.rchk_by; new.after := src.after;
          end if;
        end if;
        update inspection_items set status = 'carried', carried_to = new.id where id = src.id;
      end if;
    end if;
  else
    -- server-owned; rows from before 007 get their id on first touch
    new.defect_id := coalesce(old.defect_id, new.defect_id, new.id);  new.round := coalesce(old.round, new.round, 1);
    new.carried_from := old.carried_from;
    if pg_trigger_depth() < 2 then new.carried_to := old.carried_to; end if;
  end if;
  -- zone: follow the location text when it changes; keep the zone when the text names none
  if tg_op = 'INSERT' or new.loc is distinct from old.loc or new.zone_id is null then
    z := public.zone_for(new.project_id, coalesce(new.loc, ''));
    if z is not null then new.zone_id := z; elsif tg_op = 'UPDATE' then new.zone_id := old.zone_id; end if;
  end if;
  -- a carried item is closed here; its story continues in the newer report
  if tg_op = 'UPDATE' and old.status = 'carried' and pg_trigger_depth() < 2 then
    new.status := 'carried'; new.rres := old.rres; new.assignee_id := old.assignee_id;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.status = 'carried' and old_status is distinct from 'carried' and pg_trigger_depth() < 2 then
    raise exception 'an item is carried only by a follow-up report';
  end if;
  if new.status = 'carried' then return new; end if;
  -- taken over from the older report, or handed back with its state (report_bin_items() below): no transition is made here
  if keep or (tg_op = 'UPDATE' and old.status = 'carried') then return new; end if;
  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and not exists (select 1 from project_members
                     where project_id = new.project_id and user_id = new.assignee_id) then
    raise exception 'assignee must be a member of the project';
  end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status
     and new.rres is distinct from old.rres then
    new.status := case new.rres when 'ok' then 'approved'
                                when 'bad' then 'rejected'
                                else case when new.assignee_id is null then 'open' else 'assigned' end end;
  end if;
  if new.res not in ('fix','bad') then
    new.status := null; new.rres := '';
  elsif new.status is null then
    new.status := case when new.rres = 'ok' then 'approved'
                       when new.rres = 'bad' then 'rejected'
                       when new.assignee_id is not null then 'assigned'
                       else 'open' end;
  elsif new.status = 'open' and new.assignee_id is not null then
    new.status := 'assigned';
  elsif new.status = 'assigned' and new.assignee_id is null then
    new.status := 'open';
  end if;
  if new.status = 'approved' then
    new.rres := 'ok';
    if new.rdate = '' then new.rdate := to_char(now() at time zone 'Asia/Bangkok', 'YYYY-MM-DD'); end if;
  elsif new.status = 'rejected' then
    new.rres := 'bad';
  elsif new.status in ('open','assigned','fixed') then
    new.rres := '';
  end if;
  -- who may make the transition. OLD values decide: clearing assignee_id / fixed_by in the same write changes nothing.
  if uid is not null and new.status is distinct from old_status then
    if new.status in ('approved','rejected') then
      if tg_op = 'UPDATE' and (uid = old.assignee_id or uid = old.fixed_by) then
        raise exception 'the person who fixed an item cannot close it' using errcode = '42501';
      end if;
      if not (public.is_inspector(new.project_id) and public.has_perm(new.project_id, 'ins_recheck')) then
        raise exception 'you do not have permission to recheck' using errcode = '42501';
      end if;
    elsif new.status = 'fixed' then
      if old_status not in ('assigned','rejected') then raise exception 'item is %, cannot report fixed', old_status; end if;
      if old.assignee_id is distinct from uid and not public.is_inspection_owner(new.inspection_id) then
        raise exception 'only the assignee or the document owner may report fixed' using errcode = '42501';
      end if;
    elsif old_status in ('fixed','approved','rejected') then
      raise exception 'an item that is % cannot go back to %', old_status, coalesce(new.status, 'no defect') using errcode = '42501';
    end if;
  end if;
  if new.rres in ('ok','bad') and new.rres is distinct from old_rres then
    new.rchk_at := now();
    new.rchk_by := uid;
  end if;
  if new.status = 'fixed' and old_status is distinct from 'fixed' then
    new.fixed_at := now();
    new.fixed_by := coalesce(uid, new.fixed_by);
  end if;
  return new;
end $$;

-- a hold point: a defect is judged where it is now, also when a revision has the same round
do $$
declare d text; a text := 'order by e.round desc, e.updated_at desc';
begin
  select pg_get_functiondef('public.task_hold_blockers(text)'::regprocedure) into d;
  if position('(e.status = ''carried'')' in d) = 0 then
    if position(a in d) = 0 then raise exception '041: task_hold_blockers() is not the version of 037, change this migration'; end if;
    execute replace(d, a, 'order by (e.status = ''carried''), e.round desc, e.updated_at desc');
  end if;
end $$;

-- an unsigned report that took over defects goes to the bin: they go back, with what happened to them since. Out of the bin: the other way.
create or replace function public.report_bin_items() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare t inspection_items; s inspection_items; a inspection_items; dest text;
begin
  if (new.deleted_at is null) = (old.deleted_at is null) then return null; end if;
  for t in select * from inspection_items where inspection_id = new.id and carried_from is not null for update loop
    select * into s from inspection_items where id = t.carried_from for update;
    if not found then continue; end if;
    if new.deleted_at is not null then
      if s.carried_to is distinct from t.id or t.status = 'carried' then continue; end if;
      a := t; dest := s.id;
    else
      if t.carried_to is distinct from s.id then continue; end if;
      -- gone on somewhere else in the meantime: this copy points there
      if s.status = 'carried' then update inspection_items set carried_to = s.carried_to where id = t.id; continue; end if;
      a := s; dest := t.id;
    end if;
    update inspection_items set status = 'carried', carried_to = dest where id = a.id;
    update inspection_items set carried_to = null, status = a.status, rres = a.rres, rnote = a.rnote, rdate = a.rdate, rchk_at = a.rchk_at, rchk_by = a.rchk_by,
           assignee_id = a.assignee_id, due_date = a.due_date, fixed_at = a.fixed_at, fixed_by = a.fixed_by, fixed_note = a.fixed_note,
           after = after || array(select x from unnest(a.after) x where not x = any(after))
     where id = dest;
  end loop;
  if new.revision_of is not null and new.signed_at is null then
    update inspections set meta = case when new.deleted_at is null then meta || jsonb_build_object('revBy', new.id, 'revByNo', new.rev_no)
                                       when meta ->> 'revBy' = new.id then meta - 'revBy' - 'revByNo' else meta end
     where id = new.revision_of and superseded_by is null;
  end if;
  return null;
end $$;
drop trigger if exists inspections_bin_items on public.inspections;
create trigger inspections_bin_items after update of deleted_at on public.inspections for each row execute function public.report_bin_items();

-- revisions made before this migration
do $$
begin
  alter table inspections disable trigger user;
  update inspections n set revision_of = o.id, rev_no = greatest(1, case when n.meta ->> 'revNo' ~ '^[0-9]{1,4}$' then (n.meta ->> 'revNo')::int else 1 end)
    from inspections o where n.revision_of is null and o.id = n.meta ->> 'revOf' and o.project_id = n.project_id and o.id <> n.id and o.signed_at is not null;
  update inspections o set superseded_by = n.id, superseded_at = n.signed_at
    from (select distinct on (revision_of) * from inspections where revision_of is not null and signed_at is not null and deleted_at is null order by revision_of, signed_at desc) n
   where o.id = n.revision_of and o.superseded_by is null;
  alter table inspections enable trigger user;
end $$;

-- ---------------------------------------------------------------------
-- 2. seals
-- ---------------------------------------------------------------------
create table if not exists public.evidence_seals (
  code          text primary key check (code ~ '^[0-9A-F]{12}$'),
  kind          text not null check (kind in ('report','file')),
  project_id    text not null,                                          -- no foreign keys: a seal outlives the clean-up of old reports
  inspection_id text,                                                   -- kind report
  file_key      text,                                                   -- kind file: what the file is about (a sub-item)
  content_sha256 text not null,
  snapshot      jsonb not null,                                         -- what the public page shows, as it was at sealing time
  sealed_by     uuid references auth.users(id) on delete set null,
  sealed_at     timestamptz not null default now(),
  check ((kind = 'report') = (inspection_id is not null) and (kind = 'file') = (file_key is not null))
);
create unique index if not exists evidence_seals_report on public.evidence_seals(inspection_id) where kind = 'report';
create index if not exists evidence_seals_file on public.evidence_seals(project_id, file_key, sealed_at desc) where kind = 'file';
alter table public.evidence_seals enable row level security;
revoke all on public.evidence_seals from public, anon, authenticated;
grant select on public.evidence_seals to authenticated;
drop policy if exists evidence_seals_select on public.evidence_seals;
create policy evidence_seals_select on public.evidence_seals for select to authenticated
  using (case kind when 'report' then exists (select 1 from public.inspections i where i.id = inspection_id) else public.can_see_project(project_id) end);

create or replace function public.new_seal_code() returns text
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare c text;
begin
  loop
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8) || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
    exit when not exists (select 1 from evidence_seals where code = c);
  end loop;
  return c;
end $$;

create or replace function public.seal_signature(s public.inspection_signatures) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare i inspections; c text; n int; good int; bad int;
begin
  select code into c from evidence_seals where kind = 'report' and inspection_id = s.inspection_id;
  if found then return c; end if;
  select * into i from inspections where id = s.inspection_id;
  select count(*), count(*) filter (where res = 'ok'), count(*) filter (where res in ('fix','bad')) into n, good, bad from inspection_items
   where inspection_id = i.id and (btrim(chk) <> '' or btrim(loc) <> '' or btrim(note) <> '' or res <> '');
  c := public.new_seal_code();
  insert into evidence_seals(code, kind, project_id, inspection_id, content_sha256, sealed_by, snapshot)
  values (c, 'report', i.project_id, i.id, s.content_sha256, s.signer_id, jsonb_build_object(
    'project', (select name from projects where id = i.project_id), 'docno', i.docno, 'work', i.work, 'date', i.insp_date, 'rev', i.rev_no,
    'signer', s.signer_name_snap, 'position', s.fields ->> 'pos', 'licence', s.license_no_snap, 'licence_type', s.fields ->> 'lt',
    'licence_ok', s.license_ok, 'device_at', s.device_at, 'server_at', s.server_at, 'n', n, 'ok', good, 'fix', bad));
  return c;
end $$;

create or replace function public.report_sealed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare i inspections;
begin
  if new.role <> 'inspector' or new.mode = 'legacy' then return null; end if;
  select * into i from inspections where id = new.inspection_id;
  if i.revision_of is not null then
    perform 1 from inspections where id = i.revision_of for update;
    if exists (select 1 from inspections where id = i.revision_of and superseded_by is not null and superseded_by <> i.id) then
      raise exception 'the original already has a signed revision: revise that one' using errcode = '22023';
    end if;
    update inspections set superseded_by = i.id, superseded_at = now(), meta = meta || jsonb_build_object('revBy', i.id, 'revByNo', i.rev_no) where id = i.revision_of;
  end if;
  perform public.seal_signature(new);
  return null;
end $$;
drop trigger if exists inspection_signatures_seal on public.inspection_signatures;
create trigger inspection_signatures_seal after insert on public.inspection_signatures for each row execute function public.report_sealed();
-- signed between 036 and now
select public.seal_signature(s) from public.inspection_signatures s where s.role = 'inspector' and s.mode <> 'legacy' and s.voided_at is null;

-- one code for the file of all rounds of a sub-item. The same reports again: the same code.
create or replace function public.seal_file(p_project text, p_key text, p_title text, p_reports text[]) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare parts jsonb; h text; last evidence_seals; c text;
begin
  if not public.is_member(p_project) or public.my_contractor(p_project) is not null then raise exception 'not a member of this project' using errcode = '42501'; end if;
  if btrim(coalesce(p_key, '')) = '' or length(p_key) > 200 or cardinality(p_reports) not between 1 and 200 then raise exception 'nothing to seal' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('seal_file:' || p_project || p_key));
  select jsonb_agg(jsonb_build_object('code', e.code, 'docno', e.snapshot ->> 'docno', 'sha', e.content_sha256) order by i.signed_at, i.id) into parts
    from inspections i join evidence_seals e on e.kind = 'report' and e.inspection_id = i.id
   where i.id = any(p_reports) and i.project_id = p_project and i.deleted_at is null;
  if parts is null or jsonb_array_length(parts) <> (select count(distinct x) from unnest(p_reports) x) then
    raise exception 'every report in the file has to be signed' using errcode = '22023';
  end if;
  h := encode(sha256(convert_to(parts::text, 'UTF8')), 'hex');
  select * into last from evidence_seals where kind = 'file' and project_id = p_project and file_key = p_key order by sealed_at desc limit 1;
  if last.content_sha256 = h then return last.code; end if;
  c := public.new_seal_code();
  insert into evidence_seals(code, kind, project_id, file_key, content_sha256, sealed_by, snapshot, sealed_at) values (c, 'file', p_project, p_key, h, auth.uid(),
    jsonb_build_object('project', (select name from projects where id = p_project), 'work', left(btrim(coalesce(p_title, '')), 200),
      'server_at', now(), 'parts', (select jsonb_agg(x - 'sha') from jsonb_array_elements(parts) x)), clock_timestamp());
  return c;
end $$;

-- for anyone with the code. null = no such code. state: 'current' | 'replaced' | 'withdrawn' (cancelled) | 'changed' (not what was signed)
create or replace function public.verify_seal(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s evidence_seals; i inspections; n evidence_seals; a record; c text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
begin
  select * into s from evidence_seals where code = c;
  if not found then return null; end if;
  if s.kind = 'file' then
    select * into n from evidence_seals where kind = 'file' and project_id = s.project_id and file_key = s.file_key and sealed_at > s.sealed_at order by sealed_at desc limit 1;
    return s.snapshot || jsonb_build_object('kind', 'file', 'code', s.code, 'state', case when n.code is null then 'current' else 'replaced' end,
      'by', case when n.code is not null then jsonb_build_object('code', n.code, 'at', n.sealed_at) end,
      'parts', (select jsonb_agg(p || jsonb_build_object('replaced', exists (select 1 from evidence_seals e join inspections x on x.id = e.inspection_id
                                                                         where e.code = p ->> 'code' and x.superseded_by is not null))) from jsonb_array_elements(s.snapshot -> 'parts') p));
  end if;
  select * into i from inspections where id = s.inspection_id;
  select * into n from evidence_seals where kind = 'report' and inspection_id = i.superseded_by;
  select m.created_at, coalesce(nullif(btrim(p.display_name), ''), 'โฟร์แมน') as name into a from messages m join profiles p on p.id = m.author
   where m.inspection_id = s.inspection_id and m.item_id is null and m.deleted_at is null and m.author <> i.owner_id
     and starts_with(m.client_id, 'ack_' || i.id || '_') and substr(m.client_id, length(i.id) + 6) ~ '^[0-9a-z]+_[0-9a-f]{8}$' order by m.id limit 1;
  return s.snapshot || jsonb_build_object('kind', 'report', 'code', s.code,
    'state', case when i.id is null or i.deleted_at is not null then 'withdrawn' when i.superseded_by is not null then 'replaced'
                  when public.inspection_sha(i.id) is distinct from s.content_sha256 then 'changed' else 'current' end,
    'by', case when i.superseded_by is not null then jsonb_build_object('code', n.code, 'docno', n.snapshot ->> 'docno', 'at', i.superseded_at) end,
    'ack', case when a.created_at is not null then jsonb_build_object('name', a.name, 'at', a.created_at) end);
end $$;

select public.harden_functions();
grant execute on function public.seal_file(text, text, text, text[]) to authenticated;
revoke execute on function public.new_seal_code(), public.seal_signature(public.inspection_signatures) from public, anon, authenticated;
revoke execute on function public.verify_seal(text) from public;
grant execute on function public.verify_seal(text) to anon, authenticated;
do $$ begin execute format('create or replace function public.qc_schema() returns int language sql immutable as ''select %s''', greatest(public.qc_schema(), 41)); end $$;
