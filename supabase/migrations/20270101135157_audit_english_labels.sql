-- English-first item/warehouse labels in batch audit details (English name when
-- set, falling back to the Arabic name). Audit keys, actions and RLS unchanged.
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
        'item', (select case when sku is null then '—' else sku || ' · ' || coalesce(nullif(btrim(name_en), ''), name_ar) end from public.inventory_items where id = old.item_id),
        'warehouse_id', old.warehouse_id,
        'warehouse', (select case when code is null then '—' else code || ' · ' || coalesce(nullif(btrim(name_en), ''), name_ar) end from public.inventory_warehouses where id = old.warehouse_id),
        'status', old.status, 'production_date', old.production_date, 'expiry_date', old.expiry_date,
        'qc_ref', old.qc_ref, 'notes', old.notes),
      'after', jsonb_build_object(
        'batch_no', new.batch_no,
        'item_id', new.item_id,
        'item', (select case when sku is null then '—' else sku || ' · ' || coalesce(nullif(btrim(name_en), ''), name_ar) end from public.inventory_items where id = new.item_id),
        'warehouse_id', new.warehouse_id,
        'warehouse', (select case when code is null then '—' else code || ' · ' || coalesce(nullif(btrim(name_en), ''), name_ar) end from public.inventory_warehouses where id = new.warehouse_id),
        'status', new.status, 'production_date', new.production_date, 'expiry_date', new.expiry_date,
        'qc_ref', new.qc_ref, 'notes', new.notes)));
  return new;
end;
$$;
revoke execute on function public.inventory_batch_audit() from public, anon, authenticated;

notify pgrst, 'reload schema';
