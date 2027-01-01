-- Public trace page support:
-- 1) a short, unguessable public trace code on every batch (used by label QR
--    links instead of exposing the internal batch UUID);
-- 2) a whitelisted SECURITY DEFINER RPC that lets an unauthenticated phone
--    that scanned a printed label read only safe batch facts. Notes, QC
--    references, movement ledger rows, references, users and IDs are never
--    returned. Staff still read the RLS-protected tables directly.

-- ---------------------------------------------------------------------------
-- 1) Public trace code on batches
-- ---------------------------------------------------------------------------
alter table public.inventory_batches add column if not exists public_code text;

create or replace function public.inventory_batch_assign_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.public_code is null or btrim(new.public_code) = '' then
    new.public_code := 'RW-' || upper(substr(md5(random()::text || clock_timestamp()::text || gen_random_uuid()::text), 1, 16));
  else
    new.public_code := upper(btrim(new.public_code));
  end if;
  return new;
end;
$$;

drop trigger if exists inventory_batches_assign_code on public.inventory_batches;
create trigger inventory_batches_assign_code
  before insert on public.inventory_batches
  for each row execute function public.inventory_batch_assign_code();

-- Backfill any batches that already exist before enforcing NOT NULL.
update public.inventory_batches
set public_code = 'RW-' || upper(substr(md5(random()::text || clock_timestamp()::text || id::text), 1, 16))
where public_code is null or btrim(public_code) = '';

alter table public.inventory_batches alter column public_code set not null;

alter table public.inventory_batches drop constraint if exists inventory_batches_public_code_len;
alter table public.inventory_batches
  add constraint inventory_batches_public_code_len check (char_length(public_code) between 6 and 40);

alter table public.inventory_batches drop constraint if exists inventory_batches_public_code_key;
alter table public.inventory_batches
  add constraint inventory_batches_public_code_key unique (public_code);

revoke execute on function public.inventory_batch_assign_code() from public, anon, authenticated;

-- Labels printed with a trace code must keep resolving to the same batch, so
-- the code is immutable after creation (the UI never sends it on updates).
create or replace function public.inventory_batch_guard_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.public_code is distinct from old.public_code then
    raise exception 'INVENTORY_BATCH_CODE_LOCKED';
  end if;
  return new;
end;
$$;

drop trigger if exists inventory_batches_guard_code on public.inventory_batches;
create trigger inventory_batches_guard_code
  before update on public.inventory_batches
  for each row execute function public.inventory_batch_guard_code();

revoke execute on function public.inventory_batch_guard_code() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Public (unauthenticated) lookup — whitelisted fields only
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER bypasses RLS on the three joined tables, so this function
-- IS the privacy boundary. Never add notes, qc_ref, created_by/updated_by,
-- movement rows, references, emails, warehouse codes or internal IDs here.
create or replace function public.get_public_batch_trace(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'found', true,
        'batch_no', b.batch_no,
        'item_name_ar', i.name_ar,
        'item_name_en', i.name_en,
        'item_kind', i.kind,
        'unit', i.unit,
        'production_date', b.production_date,
        'expiry_date', b.expiry_date,
        'status', b.status,
        'qty_on_hand', b.qty_on_hand,
        'warehouse_name', w.name_ar,
        'updated_at', b.updated_at
      )
      from public.inventory_batches b
      join public.inventory_items i on i.id = b.item_id
      join public.inventory_warehouses w on w.id = b.warehouse_id
      where b.public_code = upper(btrim(coalesce(p_code, '')))
      limit 1
    ),
    jsonb_build_object('found', false)
  );
$$;

revoke all on function public.get_public_batch_trace(text) from public;
grant execute on function public.get_public_batch_trace(text) to anon, authenticated;
