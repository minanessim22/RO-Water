/**
 * Inventory domain: master data, batches, the movement ledger, derived stock
 * status/expiry/low-stock views and the client-side filters used by the
 * Inventory & Traceability screen. Pure functions only (unit-tested).
 */
import { dateISO } from './tz.ts';

export type ItemKind = 'finished' | 'raw' | 'packaging';
export type WarehouseKind = 'raw' | 'finished' | 'packaging' | 'general';
export type BatchStatus = 'available' | 'quarantine' | 'blocked';
export type MovementKind = 'receipt' | 'production' | 'issue' | 'adjust_in' | 'adjust_out' | 'return';
export type EffectiveBatchStatus = BatchStatus | 'expiring' | 'expired' | 'empty';
export type StockStatusFilter =
  | 'all'
  | 'available'
  | 'quarantine'
  | 'blocked'
  | 'expiring'
  | 'expired'
  | 'low';

export interface InventoryWarehouse {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  kind: WarehouseKind;
  active: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name_ar: string;
  name_en: string;
  kind: ItemKind;
  unit: string;
  reorder_point: number;
  notes: string;
  active: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryBatch {
  id: string;
  item_id: string;
  warehouse_id: string;
  batch_no: string;
  /** Short public trace code printed on labels (immutable after creation). */
  public_code: string;
  production_date: string | null;
  expiry_date: string | null;
  status: BatchStatus;
  qc_ref: string;
  notes: string;
  qty_on_hand: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryMovement {
  id: string;
  batch_id: string;
  kind: MovementKind;
  qty: number;
  ref_no: string;
  note: string;
  moved_at: string;
  created_by: string | null;
  created_at: string;
}

export type Tone = 'green' | 'amber' | 'rose' | 'blue' | 'teal' | 'gray';

export const ITEM_KINDS: ItemKind[] = ['finished', 'raw', 'packaging'];
export const WAREHOUSE_KINDS: WarehouseKind[] = ['raw', 'finished', 'packaging', 'general'];
export const BATCH_STATUSES: BatchStatus[] = ['available', 'quarantine', 'blocked'];
export const MOVEMENT_KINDS: MovementKind[] = [
  'receipt',
  'production',
  'issue',
  'adjust_out',
  'adjust_in',
  'return',
];

export const ITEM_KIND_META: Record<ItemKind, { ar: string; en: string; tone: Tone }> = {
  finished: { ar: 'منتج تام', en: 'Finished', tone: 'teal' },
  raw: { ar: 'خامة', en: 'Raw material', tone: 'amber' },
  packaging: { ar: 'تعبئة وتغليف', en: 'Packaging', tone: 'blue' },
};

export const WAREHOUSE_KIND_META: Record<WarehouseKind, { ar: string; en: string; tone: Tone }> = {
  raw: { ar: 'خامات', en: 'Raw materials', tone: 'amber' },
  finished: { ar: 'تام', en: 'Finished goods', tone: 'teal' },
  packaging: { ar: 'تغليف', en: 'Packaging', tone: 'blue' },
  general: { ar: 'عام', en: 'General', tone: 'gray' },
};

export const BATCH_STATUS_META: Record<BatchStatus, { ar: string; en: string; tone: Tone }> = {
  available: { ar: 'متاح', en: 'Available', tone: 'green' },
  quarantine: { ar: 'تحت الفحص', en: 'Quarantine', tone: 'amber' },
  blocked: { ar: 'محجوز', en: 'Blocked', tone: 'rose' },
};

export const EFFECTIVE_STATUS_META: Record<EffectiveBatchStatus, { ar: string; en: string; tone: Tone }> = {
  available: { ar: 'متاح', en: 'Available', tone: 'green' },
  quarantine: { ar: 'تحت الفحص', en: 'Quarantine', tone: 'amber' },
  blocked: { ar: 'محجوز', en: 'Blocked', tone: 'rose' },
  expiring: { ar: 'قرب الانتهاء', en: 'Expiring soon', tone: 'amber' },
  expired: { ar: 'منتهي الصلاحية', en: 'Expired', tone: 'rose' },
  empty: { ar: 'منتهي الرصيد', en: 'Out of stock', tone: 'gray' },
};

export const MOVEMENT_META: Record<
  MovementKind,
  { ar: string; en: string; direction: 'in' | 'out'; tone: Tone }
> = {
  receipt: { ar: 'استلام / إضافة', en: 'Receipt', direction: 'in', tone: 'teal' },
  production: { ar: 'إنتاج تام', en: 'Production', direction: 'in', tone: 'green' },
  issue: { ar: 'صرف / بيع', en: 'Issue / sale', direction: 'out', tone: 'blue' },
  adjust_out: { ar: 'تسوية جرد بالنقص', en: 'Adjustment out', direction: 'out', tone: 'amber' },
  adjust_in: { ar: 'تسوية جرد بالزيادة', en: 'Adjustment in', direction: 'in', tone: 'amber' },
  return: { ar: 'مرتجع', en: 'Return', direction: 'in', tone: 'rose' },
};

export const EXPIRY_WARNING_DAYS = 30;
export const STOCK_STATUS_FILTERS: Array<{ value: StockStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'available', label: 'Available' },
  { value: 'quarantine', label: 'Quarantine' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'expiring', label: 'Expiring soon' },
  { value: 'expired', label: 'Expired' },
  { value: 'low', label: 'Low stock' },
];

/**
 * Preferred display names outside the Arabic Forms module: the English name
 * when set, falling back to the Arabic name (data) when it is empty.
 */
export function itemDisplayName(
  item: Pick<InventoryItem, 'name_ar' | 'name_en'> | null | undefined
): string {
  return (item?.name_en || '').trim() || (item?.name_ar || '').trim();
}

export function warehouseDisplayName(
  warehouse: Pick<InventoryWarehouse, 'name_ar' | 'name_en'> | null | undefined
): string {
  return (warehouse?.name_en || '').trim() || (warehouse?.name_ar || '').trim();
}

export function num(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/** Format an on-hand quantity with up to two decimals and no trailing zeros. */
export function formatQty(value: unknown): string {
  const n = num(value);
  return n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
}

/** Parse a quantity typed with Latin/Arabic digits; commas are thousands. */
export function parseInventoryNumber(value: string): number {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u066b]/g, '.')
    .replace(/[,\s]/g, '');
  if (!cleaned) return NaN;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function movementSigned(kind: MovementKind, qty: unknown): string {
  const sign = MOVEMENT_META[kind].direction === 'in' ? '+' : '−';
  return `${sign}${formatQty(qty)}`;
}

/** YYYY-MM-DD → DD/MM/YYYY for display; dashes for empty/invalid dates. */
export function formatInventoryDate(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (!m) return v || '—';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Timestamp → readable Cairo date/time (DD/MM/YYYY HH:mm). */
export function formatInventoryStamp(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const map: Record<string, string> = {};
  for (const part of parts) map[part.type] = part.value;
  return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute}`;
}

/** Whole days from `today` (YYYY-MM-DD) until an expiry date; null when unknown. */
export function daysUntil(expiry: string | null | undefined, today: string = dateISO(Date.now())): number | null {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})/.exec((expiry ?? '').trim());
  const m2 = /^(\d{4})-(\d{2})-(\d{2})/.exec(today.trim());
  if (!m1 || !m2) return null;
  const a = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const b = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.round((a - b) / 86_400_000);
}

export function expiryState(
  batch: Pick<InventoryBatch, 'expiry_date'>,
  today: string = dateISO(Date.now())
): 'none' | 'ok' | 'expiring' | 'expired' {
  const days = daysUntil(batch.expiry_date, today);
  if (days == null) return 'none';
  if (days < 0) return 'expired';
  if (days <= EXPIRY_WARNING_DAYS) return 'expiring';
  return 'ok';
}

/** What the stock table/status filter should show for a batch right now. */
export function effectiveBatchStatus(
  batch: Pick<InventoryBatch, 'qty_on_hand' | 'status' | 'expiry_date'>,
  today: string = dateISO(Date.now())
): EffectiveBatchStatus {
  if (num(batch.qty_on_hand) <= 0) return 'empty';
  if (batch.status !== 'available') return batch.status;
  const expiry = expiryState(batch, today);
  if (expiry === 'expired') return 'expired';
  if (expiry === 'expiring') return 'expiring';
  return 'available';
}

/** Total on-hand quantity of one item across all warehouses and batches. */
export function itemTotalQty(batches: InventoryBatch[], itemId: string): number {
  return batches.reduce(
    (sum, batch) => (batch.item_id === itemId ? sum + num(batch.qty_on_hand) : sum),
    0
  );
}

/** Low stock = an active item with a configured reorder point and total below it. */
export function isLowStock(item: InventoryItem, batches: InventoryBatch[]): boolean {
  if (!item.active) return false;
  const threshold = num(item.reorder_point);
  return threshold > 0 && itemTotalQty(batches, item.id) < threshold;
}

export interface InventorySummary {
  activeItems: number;
  inStockBatches: number;
  quarantineBatches: number;
  lowStockItems: InventoryItem[];
  expiringBatches: InventoryBatch[];
  expiredBatches: InventoryBatch[];
}

export function summarizeInventory(
  items: InventoryItem[],
  batches: InventoryBatch[],
  today: string = dateISO(Date.now())
): InventorySummary {
  const activeItems = items.filter((item) => item.active);
  return {
    activeItems: activeItems.length,
    inStockBatches: batches.filter((b) => num(b.qty_on_hand) > 0).length,
    quarantineBatches: batches.filter(
      (b) => b.status === 'quarantine' && num(b.qty_on_hand) > 0
    ).length,
    lowStockItems: activeItems.filter((item) => isLowStock(item, batches)),
    expiringBatches: batches.filter(
      (b) => num(b.qty_on_hand) > 0 && expiryState(b, today) === 'expiring'
    ),
    expiredBatches: batches.filter(
      (b) => num(b.qty_on_hand) > 0 && expiryState(b, today) === 'expired'
    ),
  };
}

export function normalizeInventorySearch(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface StockFilters {
  query?: string;
  status?: StockStatusFilter;
}

/** Search/filter the stock table (batch rows) with Arabic-aware tokens. */
export function filterStockBatches(
  batches: InventoryBatch[],
  items: InventoryItem[],
  warehouses: InventoryWarehouse[],
  filters: StockFilters,
  today: string = dateISO(Date.now())
): InventoryBatch[] {
  const itemById = new Map(items.map((item) => [item.id, item]));
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  const lowIds = new Set(
    items.filter((item) => isLowStock(item, batches)).map((item) => item.id)
  );
  const tokens = normalizeInventorySearch(filters.query ?? '').split(' ').filter(Boolean);
  const status = filters.status ?? 'all';

  return batches.filter((batch) => {
    const item = itemById.get(batch.item_id);
    const warehouse = warehouseById.get(batch.warehouse_id);
    if (!item || !warehouse) return false;

    if (status === 'available' && effectiveBatchStatus(batch, today) !== 'available') return false;
    if (status === 'quarantine' && batch.status !== 'quarantine') return false;
    if (status === 'blocked' && batch.status !== 'blocked') return false;
    if (status === 'expiring' && !(num(batch.qty_on_hand) > 0 && expiryState(batch, today) === 'expiring')) return false;
    if (status === 'expired' && !(num(batch.qty_on_hand) > 0 && expiryState(batch, today) === 'expired')) return false;
    if (status === 'low' && !lowIds.has(batch.item_id)) return false;

    if (tokens.length) {
      const haystack = normalizeInventorySearch(
        [
          item.sku,
          item.name_ar,
          item.name_en,
          batch.batch_no,
          batch.qc_ref,
          batch.notes,
          warehouse.code,
          warehouse.name_ar,
          warehouse.name_en,
        ].join(' ')
      );
      if (!tokens.every((token) => haystack.includes(token))) return false;
    }
    return true;
  });
}

/** Search the immutable movement ledger by item, batch, kind, reference or user. */
export function filterMovements(
  movements: InventoryMovement[],
  batches: InventoryBatch[],
  items: InventoryItem[],
  query: string
): InventoryMovement[] {
  const tokens = normalizeInventorySearch(query).split(' ').filter(Boolean);
  if (!tokens.length) return movements;
  const batchById = new Map(batches.map((batch) => [batch.id, batch]));
  const itemById = new Map(items.map((item) => [item.id, item]));
  return movements.filter((movement) => {
    const batch = batchById.get(movement.batch_id);
    const item = batch ? itemById.get(batch.item_id) : undefined;
    const meta = MOVEMENT_META[movement.kind];
    const haystack = normalizeInventorySearch(
      [
        batch?.batch_no,
        item?.sku,
        item?.name_ar,
        item?.name_en,
        meta?.ar,
        meta?.en,
        movement.ref_no,
        movement.note,
        movement.created_by,
      ].join(' ')
    );
    return tokens.every((token) => haystack.includes(token));
  });
}

/** Chronological events for one batch (oldest first) for its trace timeline. */
export function batchTraceEvents(movements: InventoryMovement[], batchId: string): InventoryMovement[] {
  return movements
    .filter((movement) => movement.batch_id === batchId)
    .slice()
    .sort((a, b) => {
      const at = a.moved_at || '';
      const bt = b.moved_at || '';
      return at < bt ? -1 : at > bt ? 1 : 0;
    });
}

function appUrlWithParam(param: string, value: string, base: string): string {
  const v = String(value ?? '').trim();
  const raw = String(base ?? '').trim();
  if (!v || !raw) return '';
  try {
    const url = new URL(raw);
    url.search = '';
    url.hash = '';
    url.pathname = url.pathname.replace(/[^/]*$/, '');
    if (!url.pathname.endsWith('/')) url.pathname += '/';
    return `${url.toString()}?${param}=${encodeURIComponent(v)}`;
  } catch {
    const clean = raw.replace(/[?#].*$/, '').replace(/\/+$/, '');
    return clean ? `${clean}/?${param}=${encodeURIComponent(v)}` : '';
  }
}

/**
 * Staff deep link that opens the Inventory workspace on one batch after
 * sign-in (`<base>/?batch=<id>`). The batch id is opaque; the app looks it up
 * in the inventory lists it is allowed to read. Returns '' for empty input.
 */
export function batchTraceUrl(batchId: string, base: string): string {
  return appUrlWithParam('batch', batchId, base);
}

/**
 * Public label link (`<base>/?trace=<public_code>`). Scanning a printed label
 * opens the dedicated trace page instead of the full app. The code is the
 * short uppercase `RW-…` value stored on the batch, normalized to uppercase.
 */
export function publicTraceUrl(publicCode: string, base: string): string {
  return appUrlWithParam('trace', String(publicCode ?? '').trim().toUpperCase(), base);
}

/** Turn Supabase/PostgREST errors into a readable message the UI can show. */
export function inventoryErrorMessage(error: unknown): string {
  const anyError = error as { message?: string; status?: number; net?: boolean } | null;
  const raw = String(anyError?.message ?? (error instanceof Error ? error.message : error ?? ''));
  let code = '';
  let serverMessage = raw;
  try {
    const parsed = JSON.parse(raw) as { code?: string; message?: string };
    code = parsed.code ?? '';
    serverMessage = parsed.message ?? raw;
  } catch {
    // Raw text error (network or non-JSON response): match against the text.
  }
  const haystack = `${code} ${serverMessage} ${raw}`;
  if (haystack.includes('INVENTORY_INSUFFICIENT_STOCK')) {
    return 'Not enough stock in this batch. Check the on-hand quantity before issuing.';
  }
  if (haystack.includes('INVENTORY_BALANCE_WOULD_BE_NEGATIVE')) {
    return 'This change would make the batch balance negative. Adjust or remove later movements first.';
  }
  if (haystack.includes('INVENTORY_BATCH_NOT_AVAILABLE')) {
    return 'This batch is on hold or blocked. Set its status to Available before issuing stock.';
  }
  if (haystack.includes('INVENTORY_QTY_MANAGED')) {
    return 'On-hand quantity is updated automatically from movements only.';
  }
  if (haystack.includes('INVENTORY_BATCH_IDENTITY')) {
    return 'A batch’s item, warehouse and batch number cannot be changed after creation.';
  }
  if (haystack.includes('INVENTORY_BATCH_CODE_LOCKED')) {
    return 'The public trace code is locked after creation and cannot be changed.';
  }
  if (haystack.includes('INVENTORY_BATCH_NOT_FOUND')) {
    return 'Batch not found. Reload the page and try again.';
  }
  if (haystack.includes('INVENTORY_INVALID_NEW_BATCH_KIND')) {
    return 'This movement cannot open a new batch. Use receipt, production or an upward adjustment.';
  }
  if (haystack.includes('INVENTORY_EDITOR_REQUIRED') || anyError?.status === 401 || anyError?.status === 403) {
    return 'You do not have permission for this action. Sign in with an editor account.';
  }
  if (code === '23505' || haystack.includes('duplicate key')) {
    return 'This SKU, code or batch number is already in use. Choose a different one.';
  }
  if (code === '23502' || code === '23514' || code === '22P02' || anyError?.status === 400) {
    return 'Check the details: name, code, unit, quantity and dates.';
  }
  if (anyError?.net) return 'No internet connection. Try again once you are back online.';
  return 'Could not complete the action. Please try again.';
}
