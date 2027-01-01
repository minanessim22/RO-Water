/**
 * Inventory data access (`public.inventory_*`).
 *
 * The movement ledger is the single source of truth for on-hand quantity: the
 * database trigger updates `inventory_batches.qty_on_hand` from inserted
 * movements, so this module NEVER sends `qty_on_hand` on create/update. The
 * only ways to change stock are:
 *   - createMovement() on an existing batch;
 *   - createBatchWithMovement() (one atomic RPC: new batch + first movement).
 * Ledger rows are append-only (no update/delete helpers, and RLS allows none).
 */
import { supabase } from './supabase.ts';
import { num } from '../domain/inventory.ts';
import type {
  BatchStatus,
  InventoryBatch,
  InventoryItem,
  InventoryMovement,
  InventoryWarehouse,
  ItemKind,
  MovementKind,
  WarehouseKind,
} from '../domain/inventory.ts';

const REP = 'return=representation';
const ROW_LIMIT = 5000;

type Row = Record<string, unknown>;

const str = (value: unknown): string => (value == null ? '' : String(value));
const strOrNull = (value: unknown): string | null => {
  const s = str(value).trim();
  return s ? s : null;
};
const bool = (value: unknown): boolean => value === true || value === 'true' || value === 1;

export function mapWarehouse(row: Row): InventoryWarehouse {
  return {
    id: str(row.id),
    code: str(row.code),
    name_ar: str(row.name_ar),
    name_en: str(row.name_en),
    kind: (str(row.kind) || 'general') as WarehouseKind,
    active: bool(row.active),
    created_by: strOrNull(row.created_by),
    updated_by: strOrNull(row.updated_by),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}

export function mapItem(row: Row): InventoryItem {
  return {
    id: str(row.id),
    sku: str(row.sku),
    name_ar: str(row.name_ar),
    name_en: str(row.name_en),
    kind: (str(row.kind) || 'raw') as ItemKind,
    unit: str(row.unit),
    reorder_point: num(row.reorder_point),
    notes: str(row.notes),
    active: bool(row.active),
    created_by: strOrNull(row.created_by),
    updated_by: strOrNull(row.updated_by),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}

export function mapBatch(row: Row): InventoryBatch {
  return {
    id: str(row.id),
    item_id: str(row.item_id),
    warehouse_id: str(row.warehouse_id),
    batch_no: str(row.batch_no),
    production_date: strOrNull(row.production_date),
    expiry_date: strOrNull(row.expiry_date),
    status: (str(row.status) || 'available') as BatchStatus,
    qc_ref: str(row.qc_ref),
    notes: str(row.notes),
    qty_on_hand: num(row.qty_on_hand),
    created_by: strOrNull(row.created_by),
    updated_by: strOrNull(row.updated_by),
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
  };
}

export function mapMovement(row: Row): InventoryMovement {
  return {
    id: str(row.id),
    batch_id: str(row.batch_id),
    kind: str(row.kind) as MovementKind,
    qty: num(row.qty),
    ref_no: str(row.ref_no),
    note: str(row.note),
    moved_at: str(row.moved_at),
    created_by: strOrNull(row.created_by),
    created_at: str(row.created_at),
  };
}

export interface InventorySnapshot {
  items: InventoryItem[];
  warehouses: InventoryWarehouse[];
  batches: InventoryBatch[];
  movements: InventoryMovement[];
}

/** Load the full inventory workspace in one parallel round-trip. */
export async function fetchInventory(): Promise<InventorySnapshot> {
  const [items, warehouses, batches, movements] = await Promise.all([
    supabase.api<Row[]>('GET', `inventory_items?select=*&order=name_ar.asc&limit=${ROW_LIMIT}`),
    supabase.api<Row[]>('GET', `inventory_warehouses?select=*&order=code.asc&limit=${ROW_LIMIT}`),
    supabase.api<Row[]>(
      'GET',
      `inventory_batches?select=*&order=updated_at.desc&limit=${ROW_LIMIT}`
    ),
    supabase.api<Row[]>(
      'GET',
      `inventory_movements?select=*&order=moved_at.desc&limit=${ROW_LIMIT}`
    ),
  ]);
  return {
    items: (Array.isArray(items) ? items : []).map(mapItem),
    warehouses: (Array.isArray(warehouses) ? warehouses : []).map(mapWarehouse),
    batches: (Array.isArray(batches) ? batches : []).map(mapBatch),
    movements: (Array.isArray(movements) ? movements : []).map(mapMovement),
  };
}

// ---------------------------------------------------------------------------
// Master data — items
// ---------------------------------------------------------------------------

export interface ItemInput {
  sku: string;
  name_ar: string;
  name_en: string;
  kind: ItemKind;
  unit: string;
  reorder_point: number;
  notes: string;
  active: boolean;
}

function itemBody(input: ItemInput): Row {
  return {
    sku: input.sku.trim().toUpperCase(),
    name_ar: input.name_ar.trim(),
    name_en: strOrNull(input.name_en),
    kind: input.kind,
    unit: input.unit.trim(),
    reorder_point: input.reorder_point,
    notes: strOrNull(input.notes),
    active: input.active,
  };
}

export async function createItem(input: ItemInput): Promise<InventoryItem | null> {
  const rows = await supabase.api<Row[]>('POST', 'inventory_items', itemBody(input), true, REP);
  return rows && rows[0] ? mapItem(rows[0]) : null;
}

export async function updateItem(id: string, input: ItemInput): Promise<InventoryItem | null> {
  const rows = await supabase.api<Row[]>(
    'PATCH',
    `inventory_items?id=eq.${encodeURIComponent(id)}`,
    itemBody(input),
    true,
    REP
  );
  return rows && rows[0] ? mapItem(rows[0]) : null;
}

// ---------------------------------------------------------------------------
// Master data — warehouses
// ---------------------------------------------------------------------------

export interface WarehouseInput {
  code: string;
  name_ar: string;
  name_en: string;
  kind: WarehouseKind;
  active: boolean;
}

function warehouseBody(input: WarehouseInput): Row {
  return {
    code: input.code.trim().toUpperCase(),
    name_ar: input.name_ar.trim(),
    name_en: strOrNull(input.name_en),
    kind: input.kind,
    active: input.active,
  };
}

export async function createWarehouse(input: WarehouseInput): Promise<InventoryWarehouse | null> {
  const rows = await supabase.api<Row[]>(
    'POST',
    'inventory_warehouses',
    warehouseBody(input),
    true,
    REP
  );
  return rows && rows[0] ? mapWarehouse(rows[0]) : null;
}

export async function updateWarehouse(
  id: string,
  input: WarehouseInput
): Promise<InventoryWarehouse | null> {
  const rows = await supabase.api<Row[]>(
    'PATCH',
    `inventory_warehouses?id=eq.${encodeURIComponent(id)}`,
    warehouseBody(input),
    true,
    REP
  );
  return rows && rows[0] ? mapWarehouse(rows[0]) : null;
}

// ---------------------------------------------------------------------------
// Batches — identity and quantity are immutable; only QA status/dates/notes
// can be corrected. The trigger rejects qty_on_hand or identity changes.
// ---------------------------------------------------------------------------

export interface BatchDetailsInput {
  status: BatchStatus;
  production_date: string;
  expiry_date: string;
  qc_ref: string;
  notes: string;
}

export async function updateBatchDetails(
  id: string,
  input: BatchDetailsInput
): Promise<InventoryBatch | null> {
  const rows = await supabase.api<Row[]>(
    'PATCH',
    `inventory_batches?id=eq.${encodeURIComponent(id)}`,
    {
      status: input.status,
      production_date: strOrNull(input.production_date),
      expiry_date: strOrNull(input.expiry_date),
      qc_ref: strOrNull(input.qc_ref),
      notes: strOrNull(input.notes),
    },
    true,
    REP
  );
  return rows && rows[0] ? mapBatch(rows[0]) : null;
}

// ---------------------------------------------------------------------------
// Movements — append-only ledger
// ---------------------------------------------------------------------------

export interface MovementInput {
  batch_id: string;
  kind: MovementKind;
  qty: number;
  ref_no: string;
  note: string;
}

export async function createMovement(input: MovementInput): Promise<InventoryMovement | null> {
  const rows = await supabase.api<Row[]>(
    'POST',
    'inventory_movements',
    {
      batch_id: input.batch_id,
      kind: input.kind,
      qty: input.qty,
      ref_no: strOrNull(input.ref_no),
      note: strOrNull(input.note),
    },
    true,
    REP
  );
  return rows && rows[0] ? mapMovement(rows[0]) : null;
}

export interface NewBatchMovementInput {
  item_id: string;
  warehouse_id: string;
  batch_no: string;
  production_date: string;
  expiry_date: string;
  qc_ref: string;
  batch_notes: string;
  kind: MovementKind;
  qty: number;
  ref_no: string;
  movement_note: string;
}

/**
 * Atomic "new batch + first movement": one database function creates the batch
 * (qty forced to 0) and inserts the inbound movement, whose trigger sets the
 * opening balance. Returns the new batch id.
 */
export async function createBatchWithMovement(input: NewBatchMovementInput): Promise<string | null> {
  const result = await supabase.api<unknown>(
    'POST',
    'rpc/create_inventory_batch_with_movement',
    {
      p_item_id: input.item_id,
      p_warehouse_id: input.warehouse_id,
      p_batch_no: input.batch_no.trim().toUpperCase(),
      p_production_date: strOrNull(input.production_date),
      p_expiry_date: strOrNull(input.expiry_date),
      p_qc_ref: strOrNull(input.qc_ref),
      p_batch_notes: strOrNull(input.batch_notes),
      p_kind: input.kind,
      p_qty: input.qty,
      p_ref_no: strOrNull(input.ref_no),
      p_movement_note: strOrNull(input.movement_note),
    },
    true,
    REP
  );
  return typeof result === 'string' ? result : null;
}
