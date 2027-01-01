/**
 * Inventory data access (`public.inventory_*`).
 *
 * The movement ledger is the single source of truth for on-hand quantity: the
 * database trigger updates `inventory_batches.qty_on_hand` from inserted
 * movements, so this module NEVER sends `qty_on_hand` on create/update. The
 * only ways to change stock are:
 *   - createMovement() on an existing batch;
 *   - createBatchWithMovement() (one atomic RPC: new batch + first movement).
 * Ledger rows are append-only for editors and viewers (RLS allows none).
 * Administrators may override a movement (update/delete) or correct a batch's
 * item, warehouse and batch number; the database keeps the balance derived
 * from the whole ledger and rejects a negative result.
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
    public_code: str(row.public_code),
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

/** Whitelisted public facts returned by the anon-callable trace RPC. */
export interface PublicTrace {
  found: boolean;
  batch_no: string;
  item_name_ar: string;
  item_name_en: string;
  item_kind: ItemKind;
  unit: string;
  production_date: string | null;
  expiry_date: string | null;
  status: BatchStatus;
  qty_on_hand: number;
  warehouse_name: string;
  updated_at: string;
}

const EMPTY_PUBLIC_TRACE: PublicTrace = {
  found: false,
  batch_no: '',
  item_name_ar: '',
  item_name_en: '',
  item_kind: 'finished',
  unit: '',
  production_date: null,
  expiry_date: null,
  status: 'available',
  qty_on_hand: 0,
  warehouse_name: '',
  updated_at: '',
};

/**
 * Public trace-page lookup. Works without a session (the RPC is granted to
 * anon) and returns ONLY whitelisted facts — never notes, QC references,
 * movements, users or internal IDs. Unknown codes return { found: false }.
 */
export async function fetchPublicTrace(code: string): Promise<PublicTrace> {
  const raw = await supabase.api<Row | null>(
    'POST',
    'rpc/get_public_batch_trace',
    { p_code: String(code ?? '').trim() },
    true,
    REP
  );
  if (!raw || raw.found !== true) return { ...EMPTY_PUBLIC_TRACE };
  return {
    found: true,
    batch_no: str(raw.batch_no),
    item_name_ar: str(raw.item_name_ar),
    item_name_en: str(raw.item_name_en),
    item_kind: (str(raw.item_kind) || 'finished') as ItemKind,
    unit: str(raw.unit),
    production_date: strOrNull(raw.production_date),
    expiry_date: strOrNull(raw.expiry_date),
    status: (str(raw.status) || 'available') as BatchStatus,
    qty_on_hand: num(raw.qty_on_hand),
    warehouse_name: str(raw.warehouse_name),
    updated_at: str(raw.updated_at),
  };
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
  /** Administrator corrections to the batch identity (all optional). */
  item_id?: string;
  warehouse_id?: string;
  batch_no?: string;
}

export async function updateBatchDetails(
  id: string,
  input: BatchDetailsInput
): Promise<InventoryBatch | null> {
  const body: Row = {
    status: input.status,
    production_date: strOrNull(input.production_date),
    expiry_date: strOrNull(input.expiry_date),
    qc_ref: strOrNull(input.qc_ref),
    notes: strOrNull(input.notes),
  };
  if (input.item_id !== undefined) body.item_id = input.item_id;
  if (input.warehouse_id !== undefined) body.warehouse_id = input.warehouse_id;
  if (input.batch_no !== undefined) body.batch_no = input.batch_no.trim().toUpperCase();
  const rows = await supabase.api<Row[]>(
    'PATCH',
    `inventory_batches?id=eq.${encodeURIComponent(id)}`,
    body,
    true,
    REP
  );
  return rows && rows[0] ? mapBatch(rows[0]) : null;
}

// ---------------------------------------------------------------------------
// Movements — append-only ledger (administrator override helpers at the end)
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

export interface MovementUpdateInput {
  kind: MovementKind;
  qty: number;
  ref_no: string;
  note: string;
}

/**
 * Administrator override: edit one ledger movement. The database trigger
 * recalculates the batch balance from all movements and rejects a negative
 * result (INVENTORY_BALANCE_WOULD_BE_NEGATIVE). `moved_at` and the original
 * author stamp are preserved.
 */
export async function updateMovement(
  id: string,
  input: MovementUpdateInput
): Promise<InventoryMovement | null> {
  const rows = await supabase.api<Row[]>(
    'PATCH',
    `inventory_movements?id=eq.${encodeURIComponent(id)}`,
    {
      kind: input.kind,
      qty: input.qty,
      ref_no: strOrNull(input.ref_no),
      note: strOrNull(input.note),
    },
    true,
    REP
  );
  if (!rows || !rows[0]) throw new Error('movement_update_failed');
  return mapMovement(rows[0]);
}

/** Administrator override: delete one ledger movement (balance is recalculated). */
export async function deleteMovement(id: string): Promise<void> {
  const rows = await supabase.api<Row[]>(
    'DELETE',
    `inventory_movements?id=eq.${encodeURIComponent(id)}`,
    undefined,
    true,
    REP
  );
  if (!rows || !rows[0]) throw new Error('movement_delete_failed');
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
