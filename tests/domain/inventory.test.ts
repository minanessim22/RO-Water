import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BATCH_STATUSES,
  BATCH_STATUS_META,
  EFFECTIVE_STATUS_META,
  ITEM_KINDS,
  ITEM_KIND_META,
  MOVEMENT_KINDS,
  MOVEMENT_META,
  STOCK_STATUS_FILTERS,
  WAREHOUSE_KINDS,
  WAREHOUSE_KIND_META,
  batchTraceEvents,
  daysUntil,
  effectiveBatchStatus,
  expiryState,
  filterMovements,
  filterStockBatches,
  formatInventoryDate,
  formatInventoryStamp,
  formatQty,
  inventoryErrorMessage,
  itemDisplayName,
  isLowStock,
  itemTotalQty,
  movementSigned,
  normalizeInventorySearch,
  parseInventoryNumber,
  summarizeInventory,
  warehouseDisplayName,
} from '../../src/domain/inventory.ts';
import type {
  InventoryBatch,
  InventoryItem,
  InventoryMovement,
  InventoryWarehouse,
} from '../../src/domain/inventory.ts';

const TODAY = '2027-01-01';

function makeItem(id: string, overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id,
    sku: 'SKU-' + id.toUpperCase(),
    name_ar: 'صنف ' + id,
    name_en: 'Item ' + id,
    kind: 'finished',
    unit: 'كرتونة',
    reorder_point: 0,
    notes: '',
    active: true,
    created_by: 'editor@panorama.test',
    updated_by: null,
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    ...overrides,
  };
}

function makeWarehouse(id: string, overrides: Partial<InventoryWarehouse> = {}): InventoryWarehouse {
  return {
    id,
    code: id.toUpperCase(),
    name_ar: 'مخزن ' + id,
    name_en: 'Warehouse ' + id,
    kind: 'general',
    active: true,
    created_by: null,
    updated_by: null,
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    ...overrides,
  };
}

function makeBatch(
  id: string,
  itemId: string,
  warehouseId: string,
  overrides: Partial<InventoryBatch> = {}
): InventoryBatch {
  return {
    id,
    item_id: itemId,
    warehouse_id: warehouseId,
    batch_no: 'B-' + id.toUpperCase(),
    public_code: 'RW-' + id.toUpperCase().padEnd(16, '0'),
    production_date: '2026-12-01',
    expiry_date: '2027-12-31',
    status: 'available',
    qc_ref: '',
    notes: '',
    qty_on_hand: 10,
    created_by: 'editor@panorama.test',
    updated_by: null,
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    ...overrides,
  };
}

function makeMovement(
  id: string,
  batchId: string,
  overrides: Partial<InventoryMovement> = {}
): InventoryMovement {
  return {
    id,
    batch_id: batchId,
    kind: 'receipt',
    qty: 10,
    ref_no: '',
    note: '',
    moved_at: '2027-01-01T08:00:00Z',
    created_by: 'editor@panorama.test',
    created_at: '2027-01-01T08:00:00Z',
    ...overrides,
  };
}

describe('inventory domain - numbers and formatting', () => {
  test('parseInventoryNumber reads Latin and Arabic digits, thousands commas and Arabic decimal separator', () => {
    assert.equal(parseInventoryNumber('70'), 70);
    assert.equal(parseInventoryNumber(' 1,234.5 '), 1234.5);
    assert.equal(parseInventoryNumber('١٢٣٤'), 1234);
    assert.equal(parseInventoryNumber('١٢٣٤٫٥'), 1234.5);
    assert.equal(parseInventoryNumber('  2 000  '), 2000);
    assert.ok(Number.isNaN(parseInventoryNumber('')));
    assert.ok(Number.isNaN(parseInventoryNumber('abc')));
  });

  test('formatQty drops trailing zeros and groups thousands', () => {
    assert.equal(formatQty('70.00'), '70');
    assert.equal(formatQty(1500), '1,500');
    assert.equal(formatQty('12.50'), '12.5');
    assert.equal(formatQty(null), '0');
  });

  test('movementSigned marks inbound kinds with + and outbound kinds with a minus sign', () => {
    assert.equal(movementSigned('receipt', 100), '+100');
    assert.equal(movementSigned('production', 12.5), '+12.5');
    assert.equal(movementSigned('adjust_in', 3), '+3');
    assert.equal(movementSigned('return', 4), '+4');
    assert.equal(movementSigned('issue', 30), '−30');
    assert.equal(movementSigned('adjust_out', 2), '−2');
  });

  test('formatInventoryDate displays DD/MM/YYYY and dashes for empty dates', () => {
    assert.equal(formatInventoryDate('2027-01-05'), '05/01/2027');
    assert.equal(formatInventoryDate(null), '—');
    assert.equal(formatInventoryDate(''), '—');
    assert.equal(formatInventoryDate('not-a-date'), 'not-a-date');
  });

  test('formatInventoryStamp renders Cairo local time and dashes for empty values', () => {
    assert.equal(formatInventoryStamp('2027-01-01T10:05:00Z'), '01/01/2027 12:05');
    assert.equal(formatInventoryStamp(null), '—');
  });
});

describe('inventory domain - expiry and derived status', () => {
  test('daysUntil counts calendar days and expiryState classifies none/ok/expiring/expired', () => {
    assert.equal(daysUntil('2027-01-01', TODAY), 0);
    assert.equal(daysUntil('2027-01-31', TODAY), 30);
    assert.equal(daysUntil('2027-02-01', TODAY), 31);
    assert.equal(daysUntil(null, TODAY), null);
    assert.equal(expiryState({ expiry_date: null }, TODAY), 'none');
    assert.equal(expiryState({ expiry_date: '2026-12-31' }, TODAY), 'expired');
    assert.equal(expiryState({ expiry_date: '2027-01-01' }, TODAY), 'expiring');
    assert.equal(expiryState({ expiry_date: '2027-01-31' }, TODAY), 'expiring');
    assert.equal(expiryState({ expiry_date: '2027-02-01' }, TODAY), 'ok');
  });

  test('effectiveBatchStatus applies empty, hold, expiry and availability precedence', () => {
    const base = { qty_on_hand: 10, expiry_date: '2027-12-31' };
    assert.equal(effectiveBatchStatus({ ...base, status: 'available' }, TODAY), 'available');
    assert.equal(effectiveBatchStatus({ ...base, status: 'quarantine' }, TODAY), 'quarantine');
    assert.equal(effectiveBatchStatus({ ...base, status: 'blocked' }, TODAY), 'blocked');
    assert.equal(effectiveBatchStatus({ ...base, status: 'available', expiry_date: null }, TODAY), 'available');
    assert.equal(effectiveBatchStatus({ ...base, status: 'available', expiry_date: '2027-01-15' }, TODAY), 'expiring');
    assert.equal(effectiveBatchStatus({ ...base, status: 'available', expiry_date: '2026-12-30' }, TODAY), 'expired');
    assert.equal(effectiveBatchStatus({ ...base, status: 'available', qty_on_hand: 0 }, TODAY), 'empty');
    assert.equal(effectiveBatchStatus({ ...base, status: 'quarantine', qty_on_hand: 0 }, TODAY), 'empty');
    assert.equal(effectiveBatchStatus({ ...base, status: 'quarantine', expiry_date: '2026-01-01' }, TODAY), 'quarantine');
  });

  test('itemTotalQty sums only the batches of one item', () => {
    const batches = [
      makeBatch('b1', 'a', 'w1', { qty_on_hand: 40 }),
      makeBatch('b2', 'a', 'w2', { qty_on_hand: '20.5' as unknown as number }),
      makeBatch('b3', 'b', 'w1', { qty_on_hand: 99 }),
    ];
    assert.equal(itemTotalQty(batches, 'a'), 60.5);
    assert.equal(itemTotalQty(batches, 'b'), 99);
    assert.equal(itemTotalQty(batches, 'missing'), 0);
  });

  test('isLowStock alerts only active items with a reorder point and total below it', () => {
    const low = makeItem('a', { reorder_point: 50 });
    const batches = [makeBatch('b1', 'a', 'w1', { qty_on_hand: 40 })];

    assert.equal(isLowStock(low, batches), true);
    assert.equal(isLowStock(low, [makeBatch('b1', 'a', 'w1', { qty_on_hand: 50 })]), false);
    assert.equal(isLowStock(makeItem('a', { reorder_point: 0 }), []), false);
    assert.equal(isLowStock(makeItem('a', { reorder_point: 50, active: false }), batches), false);
    assert.equal(isLowStock(makeItem('a', { reorder_point: 50 }), []), true);
    assert.equal(
      isLowStock(low, [
        makeBatch('b1', 'a', 'w1', { qty_on_hand: 30 }),
        makeBatch('b2', 'a', 'w2', { qty_on_hand: 20 }),
      ]),
      false
    );
    assert.equal(
      isLowStock(low, [makeBatch('b1', 'other', 'w1', { qty_on_hand: 500 })]),
      true,
      'other items never satisfy this item’s threshold'
    );
  });
});

describe('inventory domain - summary', () => {
  test('summarizeInventory counts active items, in-stock and quarantine batches, low stock and expiry alerts', () => {
    const items = [
      makeItem('a', { reorder_point: 100 }),
      makeItem('b'),
      makeItem('c', { active: false, reorder_point: 100 }),
      makeItem('d', { reorder_point: 100 }),
    ];
    const batches = [
      makeBatch('a1', 'a', 'w', { qty_on_hand: 40, expiry_date: '2027-12-31' }),
      makeBatch('a2', 'a', 'w', { qty_on_hand: 20, expiry_date: '2027-12-31' }),
      makeBatch('b1', 'b', 'w', { qty_on_hand: 10, expiry_date: null }),
      makeBatch('q1', 'b', 'w', { qty_on_hand: 5, status: 'quarantine' }),
      makeBatch('q0', 'b', 'w', { qty_on_hand: 0, status: 'quarantine' }),
      makeBatch('e1', 'b', 'w', { qty_on_hand: 8, expiry_date: '2027-01-20' }),
      makeBatch('x1', 'b', 'w', { qty_on_hand: 3, expiry_date: '2026-12-25' }),
      makeBatch('x0', 'b', 'w', { qty_on_hand: 0, expiry_date: '2026-12-25' }),
    ];

    const summary = summarizeInventory(items, batches, TODAY);
    assert.equal(summary.activeItems, 3);
    assert.equal(summary.inStockBatches, 6);
    assert.equal(summary.quarantineBatches, 1);
    assert.deepEqual(
      summary.lowStockItems.map((i) => i.id),
      ['a', 'd']
    );
    assert.deepEqual(
      summary.expiringBatches.map((b) => b.id),
      ['e1']
    );
    assert.deepEqual(
      summary.expiredBatches.map((b) => b.id),
      ['x1']
    );
  });

  test('meta tables cover every kind, status and movement', () => {
    for (const kind of ITEM_KINDS) assert.ok(ITEM_KIND_META[kind].en && ITEM_KIND_META[kind].ar);
    for (const kind of WAREHOUSE_KINDS) assert.ok(WAREHOUSE_KIND_META[kind].en);
    for (const status of BATCH_STATUSES) assert.ok(BATCH_STATUS_META[status].en);
    for (const kind of MOVEMENT_KINDS) assert.ok(MOVEMENT_META[kind].en && MOVEMENT_META[kind].direction);
    for (const key of [
      'available',
      'quarantine',
      'blocked',
      'expiring',
      'expired',
      'empty',
    ] as const) {
      assert.ok(EFFECTIVE_STATUS_META[key].en);
    }
    assert.equal(STOCK_STATUS_FILTERS[0].value, 'all');
    assert.equal(MOVEMENT_KINDS.length, 6);
  });
});

describe('inventory domain - search and filters', () => {
  const items = [
    makeItem('water', {
      sku: 'FG-500',
      name_ar: 'مياه معدنية 500 مل',
      name_en: 'Mineral Water 500ml',
      unit: 'كرتونة',
      reorder_point: 100,
    }),
    makeItem('cap', {
      sku: 'PK-CAP',
      name_ar: 'غطاء أزرق',
      name_en: 'Blue Cap',
      kind: 'packaging',
      unit: 'كيس',
      reorder_point: 0,
    }),
  ];
  const warehouses = [
    makeWarehouse('fg', { code: 'FG', name_ar: 'مخزن التام', name_en: 'Finished goods', kind: 'finished' }),
    makeWarehouse('raw', { code: 'RAW', name_ar: 'مخزن الخامات', name_en: 'Raw materials', kind: 'raw' }),
  ];
  const batches = [
    makeBatch('b1', 'water', 'fg', {
      batch_no: 'B-270101-A',
      qty_on_hand: 30,
      expiry_date: '2027-12-31',
      qc_ref: 'QC-118',
    }),
    makeBatch('b2', 'water', 'fg', {
      batch_no: 'B-261228-A',
      qty_on_hand: 20,
      expiry_date: '2027-01-10',
    }),
    makeBatch('b3', 'water', 'fg', {
      batch_no: 'B-OLD',
      qty_on_hand: 5,
      expiry_date: '2026-12-20',
    }),
    makeBatch('b4', 'water', 'fg', {
      batch_no: 'B-HOLD',
      qty_on_hand: 50,
      status: 'quarantine',
    }),
    makeBatch('b5', 'cap', 'raw', {
      batch_no: 'CAP-01',
      qty_on_hand: 0,
      expiry_date: '2027-12-31',
    }),
    makeBatch('b6', 'cap', 'raw', {
      batch_no: 'CAP-02',
      qty_on_hand: 8,
      status: 'blocked',
      expiry_date: '2027-12-31',
    }),
  ];

  test('normalizeInventorySearch unifies Arabic letter forms, diacritics and case', () => {
    assert.equal(normalizeInventorySearch('أحمد'), normalizeInventorySearch('احمد'));
    assert.equal(normalizeInventorySearch('مياة'), normalizeInventorySearch('مياه'));
    assert.equal(normalizeInventorySearch('مُصَنَّع'), normalizeInventorySearch('مصنع'));
    assert.equal(normalizeInventorySearch('  Blue   CAP '), 'blue cap');
    assert.equal(normalizeInventorySearch('مصطفى'), normalizeInventorySearch('مصطفي'));
  });

  test('filterStockBatches searches item, SKU, batch, warehouse and QC reference with multi-token AND', () => {
    const ids = (query: string) =>
      filterStockBatches(batches, items, warehouses, { query }, TODAY).map((b) => b.id);

    assert.deepEqual(ids('fg-500'), ['b1', 'b2', 'b3', 'b4']);
    assert.deepEqual(ids('مياة'), ['b1', 'b2', 'b3', 'b4']);
    assert.deepEqual(ids('B-261228-A'), ['b2']);
    assert.deepEqual(ids('CAP-02'), ['b6']);
    assert.deepEqual(ids('raw'), ['b5', 'b6']);
    assert.deepEqual(ids('QC-118'), ['b1']);
    assert.deepEqual(ids('water cap'), []);
    assert.deepEqual(ids('مياه 500'), ['b1', 'b2', 'b3', 'b4']);
  });

  test('filterStockBatches applies derived status filters', () => {
    const ids = (status: Parameters<typeof filterStockBatches>[3]['status']) =>
      filterStockBatches(batches, items, warehouses, { status }, TODAY)
        .map((b) => b.id)
        .sort();

    assert.deepEqual(ids('all'), ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']);
    assert.deepEqual(ids('available'), ['b1']);
    assert.deepEqual(ids('quarantine'), ['b4']);
    assert.deepEqual(ids('blocked'), ['b6']);
    assert.deepEqual(ids('expiring'), ['b2']);
    assert.deepEqual(ids('expired'), ['b3']);
    // water total is 30 + 20 + 5 + 50 = 105 ≥ 100 (not low); cap total is 8 with no threshold.
    assert.deepEqual(ids('low'), []);
  });

  test('low-stock filter returns the batches of an item whose total is below its reorder point', () => {
    const thresholdItems = [
      makeItem('water', { sku: 'FG-500', name_ar: 'مياه معدنية', reorder_point: 150 }),
      ...items.slice(1),
    ];
    const ids = filterStockBatches(
      batches,
      thresholdItems,
      warehouses,
      { status: 'low' },
      TODAY
    ).map((b) => b.id);
    assert.deepEqual(ids, ['b1', 'b2', 'b3', 'b4']);
  });

  test('combined query and status narrow the result; the input array is not mutated', () => {
    const snapshot = batches.map((b) => b.id);
    const result = filterStockBatches(batches, items, warehouses, { query: 'fg-500', status: 'expired' }, TODAY);
    assert.deepEqual(result.map((b) => b.id), ['b3']);
    assert.deepEqual(batches.map((b) => b.id), snapshot);
    assert.equal(filterStockBatches(batches, items, warehouses, { query: 'zzz' }, TODAY).length, 0);
  });

  test('filterMovements searches item, batch, kind label, reference, note and user', () => {
    const movements = [
      makeMovement('m1', 'b1', { kind: 'receipt', qty: 30, ref_no: 'GRN-1042', note: 'شحنة أولى' }),
      makeMovement('m2', 'b1', {
        kind: 'issue',
        qty: 5,
        ref_no: 'SO-2031',
        note: 'بيع للموزع',
        created_by: 'sara.sales@panorama.test',
      }),
      makeMovement('m3', 'b2', { kind: 'production', qty: 20, ref_no: 'WO-77' }),
    ];
    const ids = (query: string) => filterMovements(movements, batches, items, query).map((m) => m.id);

    assert.equal(ids('').length, 3);
    assert.deepEqual(ids('shahna'), []);
    assert.deepEqual(ids('شحنة'), ['m1']);
    assert.deepEqual(ids('SO-2031'), ['m2']);
    assert.deepEqual(ids('sara'), ['m2']);
    assert.deepEqual(ids('Issue'), ['m2']);
    assert.deepEqual(ids('إنتاج'), ['m3']);
    assert.deepEqual(ids('cap'), []);
    assert.deepEqual(ids('b-261228-a'), ['m3']);
    assert.deepEqual(ids('مياه بيع'), ['m2']);
    assert.deepEqual(ids('بيع SO-2031'), ['m2']);
  });
});

describe('inventory domain - trace timeline', () => {
  test('batchTraceEvents keeps one batch, sorts oldest first and does not mutate the ledger', () => {
    const movements = [
      makeMovement('m3', 'b1', { moved_at: '2027-01-03T09:00:00Z', kind: 'issue', qty: 4 }),
      makeMovement('m1', 'b1', { moved_at: '2027-01-01T08:00:00Z', kind: 'receipt', qty: 10 }),
      makeMovement('m2', 'b1', { moved_at: '2027-01-02T08:00:00Z', kind: 'production', qty: 5 }),
      makeMovement('m4', 'b2', { moved_at: '2027-01-01T08:00:00Z', kind: 'receipt', qty: 99 }),
      makeMovement('m5', 'b1', { moved_at: '2027-01-01T07:00:00Z', kind: 'adjust_in', qty: 1 }),
    ];
    const before = movements.map((m) => m.id);
    const trace = batchTraceEvents(movements, 'b1');
    assert.deepEqual(
      trace.map((m) => m.id),
      ['m5', 'm1', 'm2', 'm3']
    );
    assert.deepEqual(movements.map((m) => m.id), before);
    assert.deepEqual(batchTraceEvents(movements, 'missing'), []);
  });
});

describe('inventory domain - error messages', () => {
  test('database trigger and RPC codes map to actionable English messages', () => {
    assert.match(inventoryErrorMessage(new Error('INVENTORY_INSUFFICIENT_STOCK')), /Not enough stock/);
    assert.match(inventoryErrorMessage('INVENTORY_BATCH_NOT_AVAILABLE'), /on hold or blocked/);
    assert.match(inventoryErrorMessage('INVENTORY_QTY_MANAGED'), /updated automatically from movements/);
    assert.match(inventoryErrorMessage('INVENTORY_BATCH_IDENTITY'), /cannot be changed after creation/);
    assert.match(inventoryErrorMessage('INVENTORY_BATCH_CODE_LOCKED'), /trace code is locked/);
    assert.match(inventoryErrorMessage('INVENTORY_BATCH_NOT_FOUND'), /Batch not found/);
    assert.match(inventoryErrorMessage('INVENTORY_INVALID_NEW_BATCH_KIND'), /cannot open a new batch/);
    assert.match(
      inventoryErrorMessage(new Error('INVENTORY_BALANCE_WOULD_BE_NEGATIVE')),
      /balance negative/
    );
    assert.match(
      inventoryErrorMessage(
        '{"code":"P0001","message":"INVENTORY_BALANCE_WOULD_BE_NEGATIVE"}'
      ),
      /Adjust or remove later movements first/
    );
    assert.match(inventoryErrorMessage('INVENTORY_EDITOR_REQUIRED'), /permission/);
  });

  test('PostgREST error bodies, HTTP status, duplicates and network failures are handled', () => {
    const duplicate = Object.assign(
      new Error(JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint' })),
      { status: 409 }
    );
    assert.match(inventoryErrorMessage(duplicate), /already in use/);

    const check = Object.assign(new Error(JSON.stringify({ code: '23514', message: 'check constraint' })), {
      status: 400,
    });
    assert.match(inventoryErrorMessage(check), /Check the details/);

    const forbidden = Object.assign(new Error('permission denied'), { status: 403 });
    assert.match(inventoryErrorMessage(forbidden), /permission/);

    const net = Object.assign(new Error('network'), { net: true });
    assert.match(inventoryErrorMessage(net), /internet connection/);

    assert.match(inventoryErrorMessage(new Error('something unexpected')), /Could not complete/);
    assert.match(inventoryErrorMessage(null), /Could not complete/);
  });
});

describe('inventory - English-first display names', () => {
  test('item display name prefers English and falls back to the Arabic data name', () => {
    assert.equal(
      itemDisplayName({ name_ar: 'مياه معدنية 500 مل', name_en: 'Mineral Water 500 ml' }),
      'Mineral Water 500 ml'
    );
    assert.equal(itemDisplayName({ name_ar: 'غطاء أحمر', name_en: '' }), 'غطاء أحمر');
    assert.equal(itemDisplayName({ name_ar: 'غطاء أحمر', name_en: '   ' }), 'غطاء أحمر');
    assert.equal(itemDisplayName(null), '');
    assert.equal(itemDisplayName(undefined), '');
  });

  test('warehouse display name prefers English and falls back to the Arabic data name', () => {
    assert.equal(
      warehouseDisplayName({ name_ar: 'مخزن التام', name_en: 'Finished goods' }),
      'Finished goods'
    );
    assert.equal(warehouseDisplayName({ name_ar: 'مخزن التام', name_en: '' }), 'مخزن التام');
    assert.equal(warehouseDisplayName(null), '');
  });
});
