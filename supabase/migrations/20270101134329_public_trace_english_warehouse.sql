-- Public trace page is now English: prefer the warehouse's English name in the
-- whitelisted public lookup, falling back to the Arabic name when no English
-- name is set. The returned keys and the whitelist are unchanged.
create or replace function public.get_public_batch_trace(p_code text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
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
        'warehouse_name', coalesce(nullif(btrim(w.name_en), ''), w.name_ar),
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

notify pgrst, 'reload schema';
