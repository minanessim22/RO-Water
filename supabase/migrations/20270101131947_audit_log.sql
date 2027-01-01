-- Audit log: who changed or deleted what, and when.
-- Append-only; readable only by administrators through RLS. Inserts happen
-- only inside SECURITY DEFINER triggers/functions (no INSERT/UPDATE/DELETE
-- grants or policies for API roles).

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null,
  details jsonb not null default '{}'::jsonb
);

create index if not exists audit_log_created_at_idx on public.audit_log (created_at desc);

alter table public.audit_log enable row level security;

drop policy if exists "audit admin read" on public.audit_log;
create policy "audit admin read" on public.audit_log
  for select to authenticated using ((select public.is_admin()));

revoke all on table public.audit_log from public, anon, authenticated;
grant select on table public.audit_log to authenticated;

-- 2) Movements: administrator edits and deletes, with before/after values.
create or replace function public.inventory_movement_audit()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  v_batch_id uuid := coalesce(new.batch_id, old.batch_id);
  v_batch_no text;
  v_actor uuid := auth.uid();
  v_actor_email text;
  v_before jsonb;
  v_after jsonb;
begin
  select batch_no into v_batch_no from public.inventory_batches where id = v_batch_id;
  select email into v_actor_email from public.user_roles where user_id = v_actor;
  if tg_op = 'UPDATE' then
    v_before := jsonb_build_object('kind', old.kind, 'qty', old.qty, 'ref_no', old.ref_no, 'note', old.note);
    v_after := jsonb_build_object('kind', new.kind, 'qty', new.qty, 'ref_no', new.ref_no, 'note', new.note);
    if v_before = v_after then
      return new;
    end if;
    insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
    values (v_actor, v_actor_email, 'movement.update', 'inventory_movement', old.id::text,
      format('Movement on batch %s changed: %s %s -> %s %s', coalesce(v_batch_no, '?'), old.kind, old.qty, new.kind, new.qty),
      jsonb_build_object('batch_id', v_batch_id, 'batch_no', v_batch_no, 'before', v_before, 'after', v_after));
    return new;
  elsif tg_op = 'DELETE' then
    v_before := jsonb_build_object('kind', old.kind, 'qty', old.qty, 'ref_no', old.ref_no, 'note', old.note);
    insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
    values (v_actor, v_actor_email, 'movement.delete', 'inventory_movement', old.id::text,
      format('Movement deleted from batch %s: %s %s', coalesce(v_batch_no, '?'), old.kind, old.qty),
      jsonb_build_object('batch_id', v_batch_id, 'batch_no', v_batch_no, 'before', v_before));
    return old;
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists inventory_movements_audit on public.inventory_movements;
create trigger inventory_movements_audit
  after update or delete on public.inventory_movements
  for each row execute function public.inventory_movement_audit();
revoke execute on function public.inventory_movement_audit() from public, anon, authenticated;

-- 3) Batches: identity corrections and detail edits. Ledger-driven qty updates
--    (inventory_sync_batch_balance) change no tracked field and are ignored.
create or replace function public.inventory_batch_audit()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_email text;
  v_identity boolean;
  v_changed text[];
  v_action text;
begin
  v_identity := new.item_id is distinct from old.item_id
    or new.warehouse_id is distinct from old.warehouse_id
    or new.batch_no is distinct from old.batch_no;
  v_changed := array_remove(array[
    case when new.status is distinct from old.status then 'status' end,
    case when new.production_date is distinct from old.production_date then 'production_date' end,
    case when new.expiry_date is distinct from old.expiry_date then 'expiry_date' end,
    case when new.qc_ref is distinct from old.qc_ref then 'qc_ref' end,
    case when new.notes is distinct from old.notes then 'notes' end
  ]::text[], null::text);
  if not v_identity and coalesce(array_length(v_changed, 1), 0) = 0 then
    return new;
  end if;
  select email into v_actor_email from public.user_roles where user_id = v_actor;
  v_action := case when v_identity then 'batch.identity' else 'batch.details' end;
  insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
  values (v_actor, v_actor_email, v_action, 'inventory_batch', new.id::text,
    case when v_identity
      then format('Batch %s identity corrected to %s', old.batch_no, new.batch_no)
      else format('Batch %s details updated (%s)', new.batch_no, array_to_string(v_changed, ', '))
    end,
    jsonb_build_object(
      'batch_no', new.batch_no,
      'changed', to_jsonb(v_changed),
      'before', jsonb_build_object(
        'batch_no', old.batch_no,
        'item_id', old.item_id,
        'item', (select coalesce(sku || ' · ' || name_ar, '—') from public.inventory_items where id = old.item_id),
        'warehouse_id', old.warehouse_id,
        'warehouse', (select coalesce(code || ' · ' || name_ar, '—') from public.inventory_warehouses where id = old.warehouse_id),
        'status', old.status, 'production_date', old.production_date, 'expiry_date', old.expiry_date,
        'qc_ref', old.qc_ref, 'notes', old.notes),
      'after', jsonb_build_object(
        'batch_no', new.batch_no,
        'item_id', new.item_id,
        'item', (select coalesce(sku || ' · ' || name_ar, '—') from public.inventory_items where id = new.item_id),
        'warehouse_id', new.warehouse_id,
        'warehouse', (select coalesce(code || ' · ' || name_ar, '—') from public.inventory_warehouses where id = new.warehouse_id),
        'status', new.status, 'production_date', new.production_date, 'expiry_date', new.expiry_date,
        'qc_ref', new.qc_ref, 'notes', new.notes)));
  return new;
end;
$$;
drop trigger if exists inventory_batches_audit on public.inventory_batches;
create trigger inventory_batches_audit
  after update on public.inventory_batches
  for each row execute function public.inventory_batch_audit();
revoke execute on function public.inventory_batch_audit() from public, anon, authenticated;

-- 4) Access changes: role / timesheet updates and direct user_roles deletions.
create or replace function public.user_roles_audit()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_email text;
begin
  if current_setting('app.audit_suppress', true) = 'on' then
    return coalesce(new, old);
  end if;
  select email into v_actor_email from public.user_roles where user_id = v_actor;
  if tg_op = 'UPDATE' then
    if old.role is not distinct from new.role
       and old.timesheet is not distinct from new.timesheet
       and old.email is not distinct from new.email then
      return new;
    end if;
    insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
    values (v_actor, v_actor_email, 'access.update', 'user_access', new.user_id::text,
      format('Access for %s changed: %s / timesheet %s -> %s / timesheet %s',
        coalesce(new.email, new.user_id::text), old.role,
        case when old.timesheet then 'on' else 'off' end, new.role,
        case when new.timesheet then 'on' else 'off' end),
      jsonb_build_object('email', new.email,
        'before', jsonb_build_object('role', old.role, 'timesheet', old.timesheet),
        'after', jsonb_build_object('role', new.role, 'timesheet', new.timesheet)));
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
    values (v_actor, v_actor_email, 'access.delete', 'user_access', old.user_id::text,
      format('Access removed for %s (%s)', coalesce(old.email, old.user_id::text), old.role),
      jsonb_build_object('before', jsonb_build_object('email', old.email, 'role', old.role, 'timesheet', old.timesheet)));
    return old;
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists user_roles_audit on public.user_roles;
create trigger user_roles_audit
  after update or delete on public.user_roles
  for each row execute function public.user_roles_audit();
revoke execute on function public.user_roles_audit() from public, anon, authenticated;

notify pgrst, 'reload schema';
