-- Administrator role: full editor permissions for every module, plus:
--   * user/role management on public.user_roles;
--   * all timesheet rows;
--   * inventory overrides: edit/delete ledger movements (balance is always
--     recalculated from the whole ledger and may not go negative) and correct
--     a batch's item / warehouse / batch number.
-- The public trace code stays immutable, and on-hand quantity is still derived
-- from movements only. (The 'admin' enum value is added by admin_role_enum.)

-- 1) helpers ----------------------------------------------------------------
create or replace function public.can_view()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() = any (array['viewer'::public.app_role, 'editor'::public.app_role, 'admin'::public.app_role]);
$$;
create or replace function public.can_edit()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() = any (array['editor'::public.app_role, 'admin'::public.app_role]);
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() = 'admin'::public.app_role;
$$;
revoke execute on function public.can_view() from public, anon;
revoke execute on function public.can_edit() from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.can_view() to authenticated;
grant execute on function public.can_edit() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- 2) existing RLS policies: editor → can_edit(), read → can_view() -----------
alter policy "settings read" on public.app_settings using ((select public.can_view()));
alter policy "settings ins" on public.app_settings with check ((select public.can_edit()));
alter policy "settings upd" on public.app_settings using ((select public.can_edit())) with check ((select public.can_edit()));

alter policy "form docs read" on public.form_documents using ((select public.can_view()));
alter policy "form docs ins" on public.form_documents with check ((select public.can_edit()));
alter policy "form docs upd" on public.form_documents using ((select public.can_edit())) with check ((select public.can_edit()));
alter policy "form docs del" on public.form_documents using ((select public.can_edit()));

alter policy "inventory warehouses read" on public.inventory_warehouses using ((select public.can_view()));
alter policy "inventory warehouses ins" on public.inventory_warehouses with check ((select public.can_edit()));
alter policy "inventory warehouses upd" on public.inventory_warehouses using ((select public.can_edit())) with check ((select public.can_edit()));

alter policy "inventory items read" on public.inventory_items using ((select public.can_view()));
alter policy "inventory items ins" on public.inventory_items with check ((select public.can_edit()));
alter policy "inventory items upd" on public.inventory_items using ((select public.can_edit())) with check ((select public.can_edit()));

alter policy "inventory batches read" on public.inventory_batches using ((select public.can_view()));
alter policy "inventory batches ins" on public.inventory_batches with check ((select public.can_edit()));
alter policy "inventory batches upd" on public.inventory_batches using ((select public.can_edit())) with check ((select public.can_edit()));

alter policy "inventory movements read" on public.inventory_movements using ((select public.can_view()));
alter policy "inventory movements ins" on public.inventory_movements with check ((select public.can_edit()));

alter policy "log read" on public.log using ((select public.can_view()));
alter policy "log ins" on public.log with check ((select public.can_edit()));
alter policy "log upd" on public.log using ((select public.can_edit())) with check ((select public.can_edit()));
alter policy "log del" on public.log using ((select public.can_edit()));

alter policy "prod read" on public.production_day using ((select public.can_view()));
alter policy "prod ins" on public.production_day with check ((select public.can_edit()));
alter policy "prod upd" on public.production_day using ((select public.can_edit())) with check ((select public.can_edit()));
alter policy "prod del" on public.production_day using ((select public.can_edit()));

-- 3) admin-only policies ----------------------------------------------------
-- Timesheet: administrators may read/write every row (the personal policy
-- "timesheet owner flag" stays for everyone else).
drop policy if exists "timesheet admin all" on public.timesheet;
create policy "timesheet admin all" on public.timesheet
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
grant select, insert, update, delete on table public.timesheet to authenticated;

-- Users & roles: administrators can list all accounts and change role /
-- timesheet access. Everyone keeps the "own role" policy for their own row.
drop policy if exists "user roles admin read" on public.user_roles;
drop policy if exists "user roles admin ins" on public.user_roles;
drop policy if exists "user roles admin upd" on public.user_roles;
drop policy if exists "user roles admin del" on public.user_roles;
create policy "user roles admin read" on public.user_roles for select to authenticated using ((select public.is_admin()));
create policy "user roles admin ins" on public.user_roles for insert to authenticated with check ((select public.is_admin()));
create policy "user roles admin upd" on public.user_roles for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "user roles admin del" on public.user_roles for delete to authenticated using ((select public.is_admin()));
grant insert, update, delete on table public.user_roles to authenticated;

-- Administrator inventory overrides: update/delete ledger rows (RLS admin
-- only). The balance is recomputed from the whole ledger by a trigger below.
drop policy if exists "inventory movements admin upd" on public.inventory_movements;
drop policy if exists "inventory movements admin del" on public.inventory_movements;
create policy "inventory movements admin upd" on public.inventory_movements
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "inventory movements admin del" on public.inventory_movements
  for delete to authenticated using ((select public.is_admin()));
grant update, delete on table public.inventory_movements to authenticated;

-- 4) last-admin safety ------------------------------------------------------
-- Never allow removing/demoting the final administrator through the API.
create or replace function public.guard_last_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin'::public.app_role
     and ((tg_op = 'UPDATE' and (new.role <> 'admin'::public.app_role or new.user_id <> old.user_id))
          or tg_op = 'DELETE') then
    if not exists (
      select 1 from public.user_roles
      where role = 'admin'::public.app_role and user_id <> old.user_id
    ) then
      raise exception 'LAST_ADMIN_REQUIRED' using errcode = 'P0001';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists user_roles_guard_last_admin on public.user_roles;
create trigger user_roles_guard_last_admin
  before update or delete on public.user_roles
  for each row execute function public.guard_last_admin();
revoke execute on function public.guard_last_admin() from public, anon, authenticated;

-- 5) new-batch RPC: editor or admin -----------------------------------------
create or replace function public.create_inventory_batch_with_movement(
  p_item_id uuid, p_warehouse_id uuid, p_batch_no text, p_production_date date, p_expiry_date date,
  p_qc_ref text, p_batch_notes text, p_kind text, p_qty numeric, p_ref_no text, p_movement_note text
)
returns uuid language plpgsql security invoker set search_path to 'public' as $$
declare
  v_batch_id uuid;
begin
  if not public.can_edit() then
    raise exception 'INVENTORY_EDITOR_REQUIRED' using errcode = '42501';
  end if;
  if p_kind not in ('receipt', 'production', 'adjust_in', 'return') then
    raise exception 'INVENTORY_INVALID_NEW_BATCH_KIND' using errcode = 'P0001';
  end if;
  insert into public.inventory_batches
    (item_id, warehouse_id, batch_no, production_date, expiry_date, qc_ref, notes)
  values
    (p_item_id, p_warehouse_id, p_batch_no, p_production_date, p_expiry_date, p_qc_ref, p_batch_notes)
  returning id into v_batch_id;
  insert into public.inventory_movements (batch_id, kind, qty, ref_no, note)
  values (v_batch_id, p_kind, p_qty, p_ref_no, p_movement_note);
  return v_batch_id;
end;
$$;
revoke execute on function public.create_inventory_batch_with_movement(uuid, uuid, text, date, date, text, text, text, numeric, text, text) from public, anon;
grant execute on function public.create_inventory_batch_with_movement(uuid, uuid, text, date, date, text, text, text, numeric, text, text) to authenticated;

-- 6) batch stamp: administrators may correct item/warehouse/batch number -----
-- Quantity remains derived from the ledger for every role, and the public
-- trace code remains immutable.
create or replace function public.inventory_batch_stamp()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  new.batch_no := upper(btrim(new.batch_no));
  new.qc_ref := nullif(btrim(coalesce(new.qc_ref, '')), '');
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');

  if tg_op = 'INSERT' then
    new.qty_on_hand := 0;
    new.created_at := now();
    new.created_by := (select email from public.user_roles where user_id = auth.uid());
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
  else
    if new.qty_on_hand is distinct from old.qty_on_hand
       and current_setting('app.inventory_movement', true) is distinct from 'on' then
      raise exception 'INVENTORY_QTY_MANAGED' using errcode = 'P0001';
    end if;
    if (new.item_id <> old.item_id
       or new.warehouse_id <> old.warehouse_id
       or new.batch_no <> old.batch_no)
       and not public.is_admin() then
      raise exception 'INVENTORY_BATCH_IDENTITY' using errcode = 'P0001';
    end if;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := (select email from public.user_roles where user_id = auth.uid());
  end if;
  return new;
end;
$$;

-- 7) administrator movement overrides: recompute the affected batch balance --
create or replace function public.inventory_sync_batch_balance(p_batch_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_qty numeric;
begin
  if p_batch_id is null then return; end if;
  select coalesce(sum(case when kind in ('receipt', 'production', 'adjust_in', 'return') then qty else -qty end), 0)
    into v_qty
    from public.inventory_movements
    where batch_id = p_batch_id;
  if v_qty < 0 then
    raise exception 'INVENTORY_BALANCE_WOULD_BE_NEGATIVE' using errcode = 'P0001';
  end if;
  perform set_config('app.inventory_movement', 'on', true);
  update public.inventory_batches set qty_on_hand = v_qty where id = p_batch_id;
  perform set_config('app.inventory_movement', 'off', true);
end;
$$;

create or replace function public.inventory_movement_admin_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.batch_id is distinct from new.batch_id then
      perform public.inventory_sync_batch_balance(old.batch_id);
    end if;
    perform public.inventory_sync_batch_balance(new.batch_id);
  elsif tg_op = 'DELETE' then
    perform public.inventory_sync_batch_balance(old.batch_id);
  end if;
  return null;
end;
$$;

drop trigger if exists inventory_movements_admin_sync on public.inventory_movements;
create trigger inventory_movements_admin_sync
  after update or delete on public.inventory_movements
  for each row execute function public.inventory_movement_admin_sync();
revoke execute on function public.inventory_sync_batch_balance(uuid) from public, anon, authenticated;
revoke execute on function public.inventory_movement_admin_sync() from public, anon, authenticated;
