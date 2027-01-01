-- Inventory foundation (Phase 1, first slice):
-- master data (warehouses, items), batch stock, and an immutable movement
-- ledger. Batch balances are maintained only by the movement trigger so the
-- UI can never overwrite on-hand quantity directly.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.inventory_warehouses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  name_en text,
  kind text not null default 'general',
  active boolean not null default true,
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_warehouses_code_len check (char_length(code) between 2 and 20),
  constraint inventory_warehouses_kind_check check (kind in ('raw', 'finished', 'packaging', 'general')),
  constraint inventory_warehouses_name_len check (
    char_length(btrim(name_ar)) between 1 and 100
    and (name_en is null or char_length(name_en) <= 100)
  )
);

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name_ar text not null,
  name_en text,
  kind text not null,
  unit text not null,
  reorder_point numeric(14, 2) not null default 0 check (reorder_point >= 0),
  notes text,
  active boolean not null default true,
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_items_kind_check check (kind in ('finished', 'raw', 'packaging')),
  constraint inventory_items_sku_len check (char_length(sku) between 2 and 40),
  constraint inventory_items_name_len check (
    char_length(btrim(name_ar)) between 1 and 140
    and (name_en is null or char_length(name_en) <= 140)
  ),
  constraint inventory_items_unit_len check (char_length(btrim(unit)) between 1 and 24),
  constraint inventory_items_notes_len check (notes is null or char_length(notes) <= 500)
);

create table public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items (id) on delete restrict,
  warehouse_id uuid not null references public.inventory_warehouses (id) on delete restrict,
  batch_no text not null,
  production_date date,
  expiry_date date,
  status text not null default 'available',
  qc_ref text,
  notes text,
  qty_on_hand numeric(14, 2) not null default 0 check (qty_on_hand >= 0),
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_batches_batch_no_len check (char_length(batch_no) between 2 and 60),
  constraint inventory_batches_status_check check (status in ('available', 'quarantine', 'blocked')),
  constraint inventory_batches_dates_check check (
    production_date is null or expiry_date is null or expiry_date >= production_date
  ),
  constraint inventory_batches_qc_len check (qc_ref is null or char_length(qc_ref) <= 80),
  constraint inventory_batches_notes_len check (notes is null or char_length(notes) <= 500),
  constraint inventory_batches_identity_key unique (item_id, warehouse_id, batch_no)
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.inventory_batches (id) on delete restrict,
  kind text not null,
  qty numeric(14, 2) not null,
  ref_no text,
  note text,
  moved_at timestamptz not null default now(),
  created_by text,
  created_at timestamptz not null default now(),
  constraint inventory_movements_kind_check check (kind in ('receipt', 'production', 'issue', 'adjust_in', 'adjust_out', 'return')),
  constraint inventory_movements_qty_check check (qty > 0 and qty <= 999999999999.99),
  constraint inventory_movements_ref_len check (ref_no is null or char_length(ref_no) <= 80),
  constraint inventory_movements_note_len check (note is null or char_length(note) <= 500)
);

create index inventory_batches_item_idx on public.inventory_batches (item_id, updated_at desc);
create index inventory_batches_warehouse_idx on public.inventory_batches (warehouse_id);
create index inventory_batches_expiry_idx on public.inventory_batches (expiry_date) where expiry_date is not null;
create index inventory_movements_batch_idx on public.inventory_movements (batch_id, moved_at asc);
create index inventory_movements_moved_at_idx on public.inventory_movements (moved_at desc);

-- ---------------------------------------------------------------------------
-- Audit stamping + normalisation
-- ---------------------------------------------------------------------------
create or replace function public.inventory_warehouse_stamp()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  new.code := upper(btrim(new.code));
  new.name_ar := btrim(new.name_ar);
  new.name_en := nullif(btrim(coalesce(new.name_en, '')), '');
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := (select email from public.user_roles where user_id = auth.uid());
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := (select email from public.user_roles where user_id = auth.uid());
  end if;
  return new;
end;
$$;

create trigger inventory_warehouses_stamp
  before insert or update on public.inventory_warehouses
  for each row execute function public.inventory_warehouse_stamp();

create or replace function public.inventory_item_stamp()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  new.sku := upper(btrim(new.sku));
  new.name_ar := btrim(new.name_ar);
  new.name_en := nullif(btrim(coalesce(new.name_en, '')), '');
  new.unit := btrim(new.unit);
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := (select email from public.user_roles where user_id = auth.uid());
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := (select email from public.user_roles where user_id = auth.uid());
  end if;
  return new;
end;
$$;

create trigger inventory_items_stamp
  before insert or update on public.inventory_items
  for each row execute function public.inventory_item_stamp();

create or replace function public.inventory_batch_stamp()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  new.batch_no := upper(btrim(new.batch_no));
  new.qc_ref := nullif(btrim(coalesce(new.qc_ref, '')), '');
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');

  if tg_op = 'INSERT' then
    -- On-hand is derived from the ledger, never supplied by the client.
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
    if new.item_id <> old.item_id
       or new.warehouse_id <> old.warehouse_id
       or new.batch_no <> old.batch_no then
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

create trigger inventory_batches_stamp
  before insert or update on public.inventory_batches
  for each row execute function public.inventory_batch_stamp();

create or replace function public.inventory_movement_stamp()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  new.ref_no := nullif(btrim(coalesce(new.ref_no, '')), '');
  new.note := nullif(btrim(coalesce(new.note, '')), '');
  new.moved_at := coalesce(new.moved_at, now());
  new.created_at := now();
  new.created_by := (select email from public.user_roles where user_id = auth.uid());
  return new;
end;
$$;

create trigger inventory_movements_stamp
  before insert on public.inventory_movements
  for each row execute function public.inventory_movement_stamp();

-- ---------------------------------------------------------------------------
-- Ledger → balance. Only an inserted movement can change qty_on_hand.
-- ---------------------------------------------------------------------------
create or replace function public.inventory_apply_movement()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_batch public.inventory_batches%rowtype;
  v_sign integer;
begin
  select * into v_batch
  from public.inventory_batches
  where id = new.batch_id
  for update;

  if not found then
    raise exception 'INVENTORY_BATCH_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_sign := case
    when new.kind in ('receipt', 'production', 'adjust_in', 'return') then 1
    else -1
  end;

  if v_sign < 0 then
    if new.kind = 'issue' and v_batch.status <> 'available' then
      raise exception 'INVENTORY_BATCH_NOT_AVAILABLE' using errcode = 'P0001';
    end if;
    if v_batch.qty_on_hand < new.qty then
      raise exception 'INVENTORY_INSUFFICIENT_STOCK' using errcode = 'P0001';
    end if;
  end if;

  perform set_config('app.inventory_movement', 'on', true);
  update public.inventory_batches
  set qty_on_hand = v_batch.qty_on_hand + (v_sign * new.qty)
  where id = v_batch.id;
  perform set_config('app.inventory_movement', 'off', true);

  return new;
end;
$$;

create trigger inventory_movements_apply
  after insert on public.inventory_movements
  for each row execute function public.inventory_apply_movement();

-- Atomic create of a new batch + its first inbound movement. Runs as the
-- caller (security invoker), so RLS still requires an editor. The movement
-- trigger performs the balance update.
create or replace function public.create_inventory_batch_with_movement(
  p_item_id uuid,
  p_warehouse_id uuid,
  p_batch_no text,
  p_production_date date,
  p_expiry_date date,
  p_qc_ref text,
  p_batch_notes text,
  p_kind text,
  p_qty numeric,
  p_ref_no text,
  p_movement_note text
)
returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_batch_id uuid;
begin
  if (select public.my_role()) <> 'editor'::public.app_role then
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

-- ---------------------------------------------------------------------------
-- Row level security + least-privilege grants
-- ---------------------------------------------------------------------------
alter table public.inventory_warehouses enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_batches enable row level security;
alter table public.inventory_movements enable row level security;

create policy "inventory warehouses read" on public.inventory_warehouses
  for select to authenticated
  using ((select public.my_role()) = any (array['viewer'::public.app_role, 'editor'::public.app_role]));
create policy "inventory warehouses ins" on public.inventory_warehouses
  for insert to authenticated
  with check ((select public.my_role()) = 'editor'::public.app_role);
create policy "inventory warehouses upd" on public.inventory_warehouses
  for update to authenticated
  using ((select public.my_role()) = 'editor'::public.app_role)
  with check ((select public.my_role()) = 'editor'::public.app_role);

create policy "inventory items read" on public.inventory_items
  for select to authenticated
  using ((select public.my_role()) = any (array['viewer'::public.app_role, 'editor'::public.app_role]));
create policy "inventory items ins" on public.inventory_items
  for insert to authenticated
  with check ((select public.my_role()) = 'editor'::public.app_role);
create policy "inventory items upd" on public.inventory_items
  for update to authenticated
  using ((select public.my_role()) = 'editor'::public.app_role)
  with check ((select public.my_role()) = 'editor'::public.app_role);

create policy "inventory batches read" on public.inventory_batches
  for select to authenticated
  using ((select public.my_role()) = any (array['viewer'::public.app_role, 'editor'::public.app_role]));
create policy "inventory batches ins" on public.inventory_batches
  for insert to authenticated
  with check ((select public.my_role()) = 'editor'::public.app_role);
create policy "inventory batches upd" on public.inventory_batches
  for update to authenticated
  using ((select public.my_role()) = 'editor'::public.app_role)
  with check ((select public.my_role()) = 'editor'::public.app_role);

create policy "inventory movements read" on public.inventory_movements
  for select to authenticated
  using ((select public.my_role()) = any (array['viewer'::public.app_role, 'editor'::public.app_role]));
create policy "inventory movements ins" on public.inventory_movements
  for insert to authenticated
  with check ((select public.my_role()) = 'editor'::public.app_role);

revoke all on table public.inventory_warehouses, public.inventory_items, public.inventory_batches, public.inventory_movements from anon, public;
grant select, insert, update on table public.inventory_warehouses, public.inventory_items, public.inventory_batches to authenticated;
grant select, insert on table public.inventory_movements to authenticated;

revoke execute on function public.inventory_warehouse_stamp() from public, anon, authenticated;
revoke execute on function public.inventory_item_stamp() from public, anon, authenticated;
revoke execute on function public.inventory_batch_stamp() from public, anon, authenticated;
revoke execute on function public.inventory_movement_stamp() from public, anon, authenticated;
revoke execute on function public.inventory_apply_movement() from public, anon, authenticated;
revoke execute on function public.create_inventory_batch_with_movement(uuid, uuid, text, date, date, text, text, text, numeric, text, text) from public, anon;
grant execute on function public.create_inventory_batch_with_movement(uuid, uuid, text, date, date, text, text, text, numeric, text, text) to authenticated;

-- Default warehouses so the inventory screen is usable immediately; editors
-- can rename or add warehouses from the Master data tab.
insert into public.inventory_warehouses (code, name_ar, name_en, kind)
values
  ('RAW', 'مخزن الخامات', 'Raw materials', 'raw'),
  ('FG', 'مخزن التام', 'Finished goods', 'finished'),
  ('PK', 'مخزن التغليف', 'Packaging', 'packaging')
on conflict (code) do nothing;
