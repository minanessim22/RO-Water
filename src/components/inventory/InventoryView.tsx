import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { dateISO } from '../../domain/tz.ts';
import {
  EFFECTIVE_STATUS_META,
  EXPIRY_WARNING_DAYS,
  ITEM_KIND_META,
  MOVEMENT_META,
  STOCK_STATUS_FILTERS,
  WAREHOUSE_KIND_META,
  batchTraceEvents,
  daysUntil,
  effectiveBatchStatus,
  filterMovements,
  filterStockBatches,
  formatInventoryDate,
  formatInventoryStamp,
  formatQty,
  inventoryErrorMessage,
  isLowStock,
  movementSigned,
  normalizeInventorySearch,
  publicTraceUrl,
  summarizeInventory,
} from '../../domain/inventory.ts';
import type {
  InventoryBatch,
  InventoryItem,
  InventoryMovement,
  InventoryWarehouse,
  StockStatusFilter,
} from '../../domain/inventory.ts';
import { deleteMovement, fetchInventory } from '../../api/inventory.ts';
import type { InventorySnapshot } from '../../api/inventory.ts';
import { InvIcon } from './icons.tsx';
import type { InvIconName } from './icons.tsx';
import { QrCode } from './QrCode.tsx';
import {
  BatchDialog,
  ItemDialog,
  LabelDialog,
  MovementDialog,
  MovementEditDialog,
  WarehouseDialog,
} from './InventoryDialogs.tsx';
import type { SavedOutcome } from './InventoryDialogs.tsx';
import './inventory.css';

type TabId = 'stock' | 'movements' | 'master';

type DialogState =
  | { type: 'item'; item: InventoryItem | null }
  | { type: 'warehouse'; warehouse: InventoryWarehouse | null }
  | { type: 'batch'; batch: InventoryBatch }
  | { type: 'movement'; batchId?: string }
  | { type: 'movement-edit'; movement: InventoryMovement }
  | { type: 'label'; batch: InventoryBatch }
  | null;

const EMPTY_SNAPSHOT: InventorySnapshot = {
  items: [],
  warehouses: [],
  batches: [],
  movements: [],
};

function matchesTokens(parts: Array<string | undefined>, tokens: string[]): boolean {
  if (!tokens.length) return true;
  const haystack = normalizeInventorySearch(parts.join(' '));
  return tokens.every((token) => haystack.includes(token));
}

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

const KpiCard: React.FC<{
  icon: InvIconName;
  tone: 'teal' | 'blue' | 'amber' | 'rose';
  label: string;
  value: string;
  hint: string;
}> = ({ icon, tone, label, value, hint }) => (
  <div className={`inv-kpi inv-kpi--${tone}`}>
    <div className="inv-kpi-top">
      <span className="inv-kpi-ico">
        <InvIcon name={icon} />
      </span>
      <span className="inv-kpi-label">{label}</span>
    </div>
    <div className="inv-kpi-value">{value}</div>
    <div className="inv-kpi-hint">{hint}</div>
  </div>
);

const EmptyState: React.FC<{
  icon: InvIconName;
  title: string;
  text: string;
  action?: React.ReactNode;
}> = ({ icon, title, text, action }) => (
  <div className="inv-empty">
    <span className="inv-empty-ico">
      <InvIcon name={icon} />
    </span>
    <h3>{title}</h3>
    <p>{text}</p>
    {action && <div className="inv-empty-action">{action}</div>}
  </div>
);

// ---------------------------------------------------------------------------
// Batch trace panel
// ---------------------------------------------------------------------------

const BatchTracePanel: React.FC<{
  batch: InventoryBatch;
  item: InventoryItem;
  warehouse: InventoryWarehouse;
  movements: InventoryMovement[];
  today: string;
  canWrite: boolean;
  onEdit: (batch: InventoryBatch) => void;
  onPrintLabels: (batch: InventoryBatch) => void;
}> = ({ batch, item, warehouse, movements, today, canWrite, onEdit, onPrintLabels }) => {
  const statusKey = effectiveBatchStatus(batch, today);
  const statusMeta = EFFECTIVE_STATUS_META[statusKey];
  const events = useMemo(() => batchTraceEvents(movements, batch.id), [movements, batch.id]);

  let running = 0;
  const ledger = events.map((movement) => {
    const sign = MOVEMENT_META[movement.kind].direction === 'in' ? 1 : -1;
    running += sign * movement.qty;
    return { movement, balance: running };
  });

  const days = daysUntil(batch.expiry_date, today);
  const expiryHint =
    days == null ? '' : days < 0 ? `${Math.abs(days)}d overdue` : days <= EXPIRY_WARNING_DAYS ? `${days}d left` : '';
  const traceUrl = publicTraceUrl(
    batch.public_code,
    typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''
  );

  return (
    <aside className="inv-card inv-trace" aria-label={`Trace for batch ${batch.batch_no}`}>
      <div className="inv-trace-head">
        <div className="inv-trace-top">
          <span className="inv-trace-kicker">
            <InvIcon name="trace" />
            Batch trace
          </span>
          <span className={`inv-trace-chip inv-trace-chip--${statusMeta.tone}`}>{statusMeta.en}</span>
        </div>
        <div className="inv-trace-id">
          <span className="inv-trace-batch inv-mono">{batch.batch_no}</span>
          <h2 dir="auto">{item.name_ar}</h2>
          <p dir="auto">
            {item.sku} · {warehouse.name_ar} ({warehouse.code})
          </p>
        </div>
        <div className="inv-trace-foot">
          <div className="inv-trace-balance">
            <strong>{formatQty(batch.qty_on_hand)}</strong>
            <span dir="auto">{item.unit} on hand</span>
          </div>
          {canWrite && (
            <button
              type="button"
              className="inv-trace-edit"
              onClick={() => onEdit(batch)}
            >
              <InvIcon name="edit" />
              Edit status &amp; dates
            </button>
          )}
        </div>
      </div>

      <div className="inv-trace-body">
        {traceUrl && (
          <div className="inv-trace-qr">
            <div className="inv-trace-qr-code">
              <QrCode value={traceUrl} label={`Trace QR for batch ${batch.batch_no}`} />
            </div>
            <div className="inv-trace-qr-copy">
              <b>Scan to trace this batch</b>
              <span>
                Printed labels open this batch&apos;s public trace page. Staff sign in for the
                full history.
              </span>
              <button
                type="button"
                className="inv-btn inv-btn--ghost inv-btn--sm"
                onClick={() => onPrintLabels(batch)}
              >
                <InvIcon name="label" />
                Print labels
              </button>
            </div>
          </div>
        )}

        <dl className="inv-meta">
          <div>
            <dt>Production date</dt>
            <dd>{formatInventoryDate(batch.production_date)}</dd>
          </div>
          <div>
            <dt>Expiry date</dt>
            <dd>
              {formatInventoryDate(batch.expiry_date)}
              {expiryHint && (
                <small className={days != null && days < 0 ? 'is-bad' : 'is-warn'}>
                  {expiryHint}
                </small>
              )}
            </dd>
          </div>
          <div>
            <dt>QC reference</dt>
            <dd dir="auto">{batch.qc_ref || '—'}</dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>{formatInventoryStamp(batch.updated_at)}</dd>
          </div>
        </dl>

        {batch.notes && (
          <p className="inv-trace-notes" dir="auto">
            {batch.notes}
          </p>
        )}

        <div className="inv-trace-events-head">
          <h3>Movement history</h3>
          <span>
            {events.length} {events.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {ledger.length === 0 ? (
          <p className="inv-timeline-empty">
            No movements recorded for this batch yet. The opening entry appears here as soon as it
            is posted.
          </p>
        ) : (
          <ol className="inv-timeline">
            {ledger.map(({ movement, balance }) => {
              const meta = MOVEMENT_META[movement.kind];
              const isIn = meta.direction === 'in';
              return (
                <li
                  key={movement.id}
                  className={`inv-timeline-item ${isIn ? 'is-in' : 'is-out'}`}
                >
                  <span className="inv-timeline-dot" aria-hidden="true" />
                  <div className="inv-timeline-card">
                    <div className="inv-timeline-row">
                      <b>{meta.en}</b>
                      <span className={`inv-timeline-qty ${isIn ? 'is-in' : 'is-out'}`}>
                        {movementSigned(movement.kind, movement.qty)}
                      </span>
                    </div>
                    <div className="inv-timeline-meta">
                      <span>{formatInventoryStamp(movement.moved_at)}</span>
                      {movement.created_by && (
                        <span title={movement.created_by}>
                          {movement.created_by.split('@')[0]}
                        </span>
                      )}
                    </div>
                    {movement.ref_no && (
                      <div className="inv-timeline-ref">
                        <span>Ref</span>
                        <b dir="auto">{movement.ref_no}</b>
                      </div>
                    )}
                    {movement.note && (
                      <p className="inv-timeline-note" dir="auto">
                        {movement.note}
                      </p>
                    )}
                    <div className="inv-timeline-balance">
                      Balance after <b>{formatQty(balance)}</b> <span dir="auto">{item.unit}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </aside>
  );
};

// ---------------------------------------------------------------------------
// Inventory view
// ---------------------------------------------------------------------------

/**
 * Inventory & Traceability workspace: batch stock, immutable movement ledger,
 * master data (items + warehouses) and per-batch trace timeline.
 *
 * Reads are available to approved viewers and editors; every write control is
 * hidden for viewers and the database enforces editor-only writes as well.
 */
export const InventoryView: React.FC = () => {
  const { canWrite, isAdmin, role } = useApp();
  const today = useMemo(() => dateISO(Date.now()), []);

  const [data, setData] = useState<InventorySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [tab, setTab] = useState<TabId>('stock');
  const [warehouseScope, setWarehouseScope] = useState<'all' | string>('all');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StockStatusFilter>('all');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [pendingBatchLink, setPendingBatchLink] = useState<string | null>(null);
  const [pendingDeleteMovementId, setPendingDeleteMovementId] = useState<string | null>(null);
  const [deletingMovementId, setDeletingMovementId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const snapshot = await fetchInventory();
      setData(snapshot);
      setLoadError('');
    } catch (error) {
      const message = inventoryErrorMessage(error);
      if (silent) setNotice({ tone: 'error', text: message });
      else setLoadError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // A scanned label opens /?batch=<id>. Consume the parameter once (so going
  // back Home does not reopen the batch) and remember it until data arrives.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('batch')) return;
    const value = (url.searchParams.get('batch') || '').trim();
    url.searchParams.delete('batch');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    setPendingBatchLink(value);
  }, []);

  useEffect(() => {
    if (!pendingBatchLink || !data) return;
    const match = data.batches.find((batch) => batch.id === pendingBatchLink);
    if (match) {
      setTab('stock');
      setStatus('all');
      setQuery('');
      setSelectedBatchId(match.id);
      setNotice({ tone: 'ok', text: `Opened the trace for batch ${match.batch_no}.` });
    } else {
      setNotice({
        tone: 'error',
        text: 'This trace link does not match a batch in your inventory. It may be from another factory or the batch was removed.',
      });
    }
    setPendingBatchLink(null);
  }, [pendingBatchLink, data]);

  const handleSaved = (outcome: SavedOutcome) => {
    setDialog(null);
    setNotice({ tone: 'ok', text: outcome.message });
    if (outcome.batchId) setSelectedBatchId(outcome.batchId);
    void load(true);
  };

  const snapshot = data ?? EMPTY_SNAPSHOT;
  const { items, warehouses, batches, movements } = snapshot;

  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const warehouseById = useMemo(
    () => new Map(warehouses.map((warehouse) => [warehouse.id, warehouse])),
    [warehouses]
  );

  // Warehouse separation: the Stock and Movements lists, the status counts and
  // the KPIs follow the selected warehouse. "All warehouses" keeps the old
  // combined view. Master data stays global.
  const scopedWarehouse = warehouseScope === 'all' ? null : warehouseById.get(warehouseScope) ?? null;
  const scopedBatches = useMemo(
    () =>
      warehouseScope === 'all'
        ? batches
        : batches.filter((batch) => batch.warehouse_id === warehouseScope),
    [batches, warehouseScope]
  );
  const scopedMovements = useMemo(() => {
    if (warehouseScope === 'all') return movements;
    const batchIds = new Set(scopedBatches.map((batch) => batch.id));
    return movements.filter((movement) => batchIds.has(movement.batch_id));
  }, [movements, scopedBatches, warehouseScope]);
  const warehouseCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const batch of batches) {
      counts.set(batch.warehouse_id, (counts.get(batch.warehouse_id) ?? 0) + 1);
    }
    return counts;
  }, [batches]);

  const summary = useMemo(
    () => summarizeInventory(items, scopedBatches, today),
    [items, scopedBatches, today]
  );
  const activeItemsInScope = useMemo(
    () =>
      warehouseScope === 'all'
        ? summary.activeItems
        : new Set(
            scopedBatches
              .map((batch) => itemById.get(batch.item_id))
              .filter((item): item is InventoryItem => !!item && item.active)
              .map((item) => item.id)
          ).size,
    [warehouseScope, summary.activeItems, scopedBatches, itemById]
  );
  const lowIds = useMemo(() => {
    const pool =
      warehouseScope === 'all'
        ? items
        : items.filter((item) => scopedBatches.some((batch) => batch.item_id === item.id));
    return new Set(pool.filter((item) => isLowStock(item, scopedBatches)).map((item) => item.id));
  }, [items, scopedBatches, warehouseScope]);

  const statusCounts = useMemo(() => {
    const counts: Record<StockStatusFilter, number> = {
      all: 0,
      available: 0,
      quarantine: 0,
      blocked: 0,
      expiring: 0,
      expired: 0,
      low: 0,
    };
    for (const filter of STOCK_STATUS_FILTERS) {
      counts[filter.value] = filterStockBatches(
        scopedBatches,
        items,
        warehouses,
        { query, status: filter.value },
        today
      ).length;
    }
    return counts;
  }, [scopedBatches, items, warehouses, query, today]);

  const visibleBatches = useMemo(
    () => filterStockBatches(scopedBatches, items, warehouses, { query, status }, today),
    [scopedBatches, items, warehouses, query, status, today]
  );

  const visibleMovements = useMemo(
    () => filterMovements(scopedMovements, scopedBatches, items, query),
    [scopedMovements, scopedBatches, items, query]
  );

  const tokens = useMemo(
    () => normalizeInventorySearch(query).split(' ').filter(Boolean),
    [query]
  );

  const visibleItems = useMemo(
    () =>
      items.filter((item) =>
        matchesTokens(
          [
            item.sku,
            item.name_ar,
            item.name_en,
            item.unit,
            item.notes,
            ITEM_KIND_META[item.kind]?.en,
            ITEM_KIND_META[item.kind]?.ar,
          ],
          tokens
        )
      ),
    [items, tokens]
  );

  const visibleWarehouses = useMemo(
    () =>
      warehouses.filter((warehouse) =>
        matchesTokens(
          [
            warehouse.code,
            warehouse.name_ar,
            warehouse.name_en,
            WAREHOUSE_KIND_META[warehouse.kind]?.en,
            WAREHOUSE_KIND_META[warehouse.kind]?.ar,
          ],
          tokens
        )
      ),
    [warehouses, tokens]
  );

  const selectedBatch = useMemo(
    () => visibleBatches.find((batch) => batch.id === selectedBatchId) ?? visibleBatches[0] ?? null,
    [visibleBatches, selectedBatchId]
  );
  const selectedItem = selectedBatch ? itemById.get(selectedBatch.item_id) : undefined;
  const selectedWarehouse = selectedBatch
    ? warehouseById.get(selectedBatch.warehouse_id)
    : undefined;

  const tabs: Array<{ id: TabId; label: string; icon: InvIconName; count: number }> = [
    { id: 'stock', label: 'Stock', icon: 'box', count: scopedBatches.length },
    { id: 'movements', label: 'Movements', icon: 'history', count: scopedMovements.length },
    { id: 'master', label: 'Master data', icon: 'layers', count: items.length + warehouses.length },
  ];

  const clearFilters = () => {
    setQuery('');
    setStatus('all');
  };

  const openMovement = () => setDialog({ type: 'movement', batchId: selectedBatch?.id });

  const handleDeleteMovement = async (movement: InventoryMovement) => {
    if (deletingMovementId) return;
    if (pendingDeleteMovementId !== movement.id) {
      setPendingDeleteMovementId(movement.id);
      setNotice(null);
      return;
    }
    setPendingDeleteMovementId(null);
    setDeletingMovementId(movement.id);
    try {
      await deleteMovement(movement.id);
      const batch = movements.find((entry) => entry.id === movement.id)?.batch_id;
      setNotice({
        tone: 'ok',
        text: `Movement deleted. The batch balance was recalculated from the remaining ledger.${
          batch ? ` (${batches.find((b) => b.id === batch)?.batch_no ?? ''})` : ''
        }`,
      });
      if (batch) setSelectedBatchId(batch);
      await load(true);
    } catch (error) {
      setNotice({ tone: 'error', text: inventoryErrorMessage(error) });
    } finally {
      setDeletingMovementId(null);
    }
  };

  return (
    <div className="inv-page">
      <header className="inv-hero">
        <div className="inv-hero-copy">
          <span className="inv-eyebrow">
            <span className="inv-eyebrow-dot" aria-hidden="true" />
            Inventory &amp; traceability
            <span className="inv-eyebrow-ar" lang="ar" dir="rtl">
              المخزون والتتبع
            </span>
          </span>
          <h1>Every batch, every movement, fully traceable.</h1>
          <p className="inv-hero-lead">
            Batch stock, an append-only movement ledger and master data for items and
            warehouses — with a complete history for every lot, from the first receipt to the
            latest issue.
          </p>
        </div>
        {canWrite && data && (
          <div className="inv-hero-actions">
            <button
              type="button"
              className="inv-btn inv-btn--ghost"
              onClick={() => setDialog({ type: 'item', item: null })}
            >
              <InvIcon name="plus" />
              Add item
            </button>
            <button type="button" className="inv-btn inv-btn--primary" onClick={openMovement}>
              <InvIcon name="plus" />
              Record movement
            </button>
          </div>
        )}
      </header>

      {notice && (
        <div
          className={`inv-notice inv-notice--${notice.tone}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          <InvIcon name={notice.tone === 'ok' ? 'check' : 'alert'} />
          <span>{notice.text}</span>
          <button
            type="button"
            className="inv-notice-close"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
          >
            <InvIcon name="close" />
          </button>
        </div>
      )}

      {!canWrite && (
        <div className="inv-readonly">
          <InvIcon name="lock" />
          <span>
            <b>Read-only access{role ? ` (${role})` : ''}:</b> you can search stock, review the
            ledger and trace batches. An editor is needed to add items, edit batches or record
            movements.
          </span>
        </div>
      )}

      {loading && !data ? (
        <div className="inv-card inv-loading" role="status" aria-live="polite">
          <span className="inv-spinner" aria-hidden="true" />
          <div>
            <b>Loading inventory…</b>
            <small>Fetching items, warehouses, batches and the movement ledger.</small>
          </div>
        </div>
      ) : loadError && !data ? (
        <div className="inv-card inv-load-error" role="alert">
          <span className="inv-load-error-ico">
            <InvIcon name="alert" />
          </span>
          <div>
            <b>Could not load inventory</b>
            <p>{loadError}</p>
          </div>
          <button
            type="button"
            className="inv-btn inv-btn--ghost"
            onClick={() => void load()}
          >
            <InvIcon name="refresh" />
            Try again
          </button>
        </div>
      ) : (
        <>
          <section className="inv-kpis" aria-label="Inventory summary">
            <KpiCard
              icon="box"
              tone="teal"
              label="Active items"
              value={String(activeItemsInScope)}
              hint={
                scopedWarehouse
                  ? `${scopedWarehouse.name_ar} · ${scopedWarehouse.code}`
                  : `${items.length} total · ${warehouses.filter((w) => w.active).length} active warehouses`
              }
            />
            <KpiCard
              icon="layers"
              tone="blue"
              label="Batches in stock"
              value={String(summary.inStockBatches)}
              hint={`${summary.quarantineBatches} in quarantine`}
            />
            <KpiCard
              icon="alert"
              tone="amber"
              label="Low-stock items"
              value={String(warehouseScope === 'all' ? summary.lowStockItems.length : lowIds.size)}
              hint="Below their reorder point"
            />
            <KpiCard
              icon="clock"
              tone="rose"
              label="Expiry alerts"
              value={String(summary.expiringBatches.length + summary.expiredBatches.length)}
              hint={`${summary.expiredBatches.length} expired · ${summary.expiringBatches.length} expiring within ${EXPIRY_WARNING_DAYS}d`}
            />
          </section>

          <section className="inv-workspace" aria-label="Inventory workspace">
            <div className="inv-toolbar">
              <div className="inv-search">
                <InvIcon name="search" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search items, SKU, batch, warehouse, reference…"
                  aria-label="Search inventory"
                  autoComplete="off"
                />
                {query && (
                  <button
                    type="button"
                    className="inv-search-clear"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                  >
                    <InvIcon name="close" />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="inv-btn inv-btn--ghost inv-refresh"
                onClick={() => void load(true)}
                disabled={loading || refreshing}
              >
                <InvIcon name="refresh" className={refreshing ? 'is-spinning' : ''} />
                Refresh
              </button>
            </div>

            <div className="inv-wh-bar">
              <span className="inv-wh-label">
                <InvIcon name="layers" />
                Warehouse
              </span>
              <div
                className="inv-wh-chips"
                role="group"
                aria-label="Filter inventory by warehouse"
              >
                <button
                  type="button"
                  className={`inv-wh-chip${warehouseScope === 'all' ? ' is-active' : ''}`}
                  aria-pressed={warehouseScope === 'all'}
                  onClick={() => setWarehouseScope('all')}
                >
                  All warehouses
                  <b>{batches.length}</b>
                </button>
                {warehouses.map((warehouse) => (
                  <button
                    key={warehouse.id}
                    type="button"
                    className={`inv-wh-chip${
                      warehouseScope === warehouse.id ? ' is-active' : ''
                    }`}
                    aria-pressed={warehouseScope === warehouse.id}
                    onClick={() => setWarehouseScope(warehouse.id)}
                  >
                    <span dir="auto">{warehouse.name_ar}</span>
                    <small className="inv-mono">{warehouse.code}</small>
                    <b>{warehouseCounts.get(warehouse.id) ?? 0}</b>
                  </button>
                ))}
              </div>
            </div>

            <div className="inv-tabs" role="tablist" aria-label="Inventory views">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`inv-tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls={`inv-panel-${t.id}`}
                  tabIndex={tab === t.id ? 0 : -1}
                  className={`inv-tab${tab === t.id ? ' is-active' : ''}`}
                  onClick={() => setTab(t.id)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                    event.preventDefault();
                    const index = tabs.findIndex((entry) => entry.id === tab);
                    const step = event.key === 'ArrowRight' ? 1 : -1;
                    const next = tabs[(index + step + tabs.length) % tabs.length];
                    setTab(next.id);
                    document.getElementById(`inv-tab-${next.id}`)?.focus();
                  }}
                >
                  <InvIcon name={t.icon} />
                  <span>{t.label}</span>
                  <b>{t.count}</b>
                </button>
              ))}
            </div>

            {tab === 'stock' && (
              <div
                id="inv-panel-stock"
                role="tabpanel"
                aria-labelledby="inv-tab-stock"
                className="inv-stock-layout"
              >
                <section className="inv-card inv-stock-card" aria-label="Batch stock">
                  <div className="inv-stock-head">
                    <div className="inv-card-title-row">
                      <h2>Batch stock</h2>
                      <span className="inv-count">{visibleBatches.length}</span>
                    </div>
                    <div
                      className="inv-filter-chips"
                      role="group"
                      aria-label="Filter batches by status"
                    >
                      {STOCK_STATUS_FILTERS.map((filter) => (
                        <button
                          key={filter.value}
                          type="button"
                          className={`inv-chip-btn${status === filter.value ? ' is-active' : ''}`}
                          aria-pressed={status === filter.value}
                          onClick={() => setStatus(filter.value)}
                        >
                          {filter.label}
                          <b>{statusCounts[filter.value]}</b>
                        </button>
                      ))}
                    </div>
                  </div>

                  {visibleBatches.length === 0 ? (
                    scopedBatches.length === 0 ? (
                      <EmptyState
                        icon="box"
                        title={
                          scopedWarehouse
                            ? `No stock in ${scopedWarehouse.name_ar}`
                            : 'No stock batches yet'
                        }
                        text={
                          scopedWarehouse
                            ? `Open the first batch in ${scopedWarehouse.name_ar} (${scopedWarehouse.code}) and record its opening receipt, production or adjustment.`
                            : 'Open the first batch and record its opening receipt, production or adjustment. Every later quantity change is another movement.'
                        }
                        action={
                          canWrite ? (
                            <button
                              type="button"
                              className="inv-btn inv-btn--primary"
                              onClick={openMovement}
                            >
                              <InvIcon name="plus" />
                              Record first movement
                            </button>
                          ) : undefined
                        }
                      />
                    ) : (
                      <EmptyState
                        icon="search"
                        title="No batches match"
                        text="Try a different search or status filter."
                        action={
                          <button
                            type="button"
                            className="inv-btn inv-btn--ghost"
                            onClick={clearFilters}
                          >
                            Clear filters
                          </button>
                        }
                      />
                    )
                  ) : (
                    <>
                      <div className="inv-table-wrap">
                        <table className="inv-table inv-stock-table">
                          <thead>
                            <tr>
                              <th scope="col">Item</th>
                              <th scope="col">Batch</th>
                              <th scope="col">Warehouse</th>
                              <th scope="col" className="inv-num">
                                On hand
                              </th>
                              <th scope="col">Expiry</th>
                              <th scope="col">Status</th>
                              <th scope="col">
                                <span className="inv-sr">Traceability</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleBatches.map((batch) => {
                              const item = itemById.get(batch.item_id);
                              const warehouse = warehouseById.get(batch.warehouse_id);
                              if (!item || !warehouse) return null;
                              const effective = effectiveBatchStatus(batch, today);
                              const effectiveMeta = EFFECTIVE_STATUS_META[effective];
                              const low = lowIds.has(item.id);
                              const days = daysUntil(batch.expiry_date, today);
                              const expiryHint =
                                days == null
                                  ? ''
                                  : days < 0
                                    ? `${Math.abs(days)}d ago`
                                    : days <= EXPIRY_WARNING_DAYS
                                      ? `in ${days}d`
                                      : '';
                              const isSelected = selectedBatch?.id === batch.id;
                              return (
                                <tr
                                  key={batch.id}
                                  className={isSelected ? 'is-selected' : undefined}
                                  onClick={() => setSelectedBatchId(batch.id)}
                                >
                                  <td>
                                    <div className="inv-cell-main">
                                      <span className="inv-cell-title" dir="auto">
                                        {item.name_ar}
                                      </span>
                                      <span className="inv-cell-sub">
                                        <span className="inv-mono">{item.sku}</span>
                                        {low && <span className="inv-mini-flag">Low stock</span>}
                                      </span>
                                    </div>
                                  </td>
                                  <td>
                                    <span className="inv-mono inv-batch-code">
                                      {batch.batch_no}
                                    </span>
                                  </td>
                                  <td>
                                    <div className="inv-cell-main">
                                      <span
                                        className="inv-cell-title inv-cell-title--sm"
                                        dir="auto"
                                      >
                                        {warehouse.name_ar}
                                      </span>
                                      <span className="inv-cell-sub">
                                        <span className="inv-mono">{warehouse.code}</span>
                                      </span>
                                    </div>
                                  </td>
                                  <td className="inv-num">
                                    <span className="inv-qty">{formatQty(batch.qty_on_hand)}</span>
                                    <small className="inv-unit" dir="auto">
                                      {item.unit}
                                    </small>
                                  </td>
                                  <td>
                                    <div className="inv-cell-main">
                                      <span className="inv-cell-title inv-cell-title--sm">
                                        {formatInventoryDate(batch.expiry_date)}
                                      </span>
                                      {expiryHint && (
                                        <span
                                          className={`inv-cell-sub${
                                            days != null && days < 0
                                              ? ' is-bad'
                                              : days != null && days <= EXPIRY_WARNING_DAYS
                                                ? ' is-warn'
                                                : ''
                                          }`}
                                        >
                                          {expiryHint}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td>
                                    <span className={`inv-chip inv-chip--${effectiveMeta.tone}`}>
                                      {effectiveMeta.en}
                                    </span>
                                  </td>
                                  <td className="inv-action-cell">
                                    <button
                                      type="button"
                                      className={`inv-trace-btn${isSelected ? ' is-active' : ''}`}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        setSelectedBatchId(batch.id);
                                      }}
                                      aria-label={`Trace batch ${batch.batch_no}`}
                                    >
                                      <InvIcon name="trace" />
                                      <span>Trace</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <p className="inv-table-foot">
                        <InvIcon name="lock" />
                        On-hand balances are maintained by the movement ledger — they cannot be
                        typed over.
                      </p>
                    </>
                  )}
                </section>

                {selectedBatch && selectedItem && selectedWarehouse && (
                  <BatchTracePanel
                    batch={selectedBatch}
                    item={selectedItem}
                    warehouse={selectedWarehouse}
                    movements={movements}
                    today={today}
                    canWrite={canWrite}
                    onEdit={(batch) => setDialog({ type: 'batch', batch })}
                    onPrintLabels={(batch) => setDialog({ type: 'label', batch })}
                  />
                )}
              </div>
            )}

            {tab === 'movements' && (
              <div
                id="inv-panel-movements"
                role="tabpanel"
                aria-labelledby="inv-tab-movements"
              >
                <section className="inv-card inv-stock-card" aria-label="Movement ledger">
                  <div className="inv-stock-head">
                    <div className="inv-card-title-row">
                      <h2>Movement ledger</h2>
                      <span className="inv-count">{visibleMovements.length}</span>
                    </div>
                    <div className="inv-ledger-note">
                      {isAdmin ? (
                        <>
                          <InvIcon name="edit" />
                          Admin override · balance recalculated from the ledger
                        </>
                      ) : (
                        <>
                          <InvIcon name="lock" />
                          Append-only · no edit or delete
                        </>
                      )}
                    </div>
                  </div>

                  {visibleMovements.length === 0 ? (
                    scopedMovements.length === 0 ? (
                      <EmptyState
                        icon="history"
                        title={
                          scopedWarehouse
                            ? `No movements in ${scopedWarehouse.name_ar} yet`
                            : 'No movements yet'
                        }
                        text={
                          scopedWarehouse
                            ? `Every receipt, production, issue, return and adjustment for ${scopedWarehouse.name_ar} (${scopedWarehouse.code}) will appear here in order.`
                            : 'Every receipt, production, issue, return and adjustment will appear here in order. Ledger entries never change or disappear.'
                        }
                        action={
                          canWrite ? (
                            <button
                              type="button"
                              className="inv-btn inv-btn--primary"
                              onClick={openMovement}
                            >
                              <InvIcon name="plus" />
                              Record movement
                            </button>
                          ) : undefined
                        }
                      />
                    ) : (
                      <EmptyState
                        icon="search"
                        title="No movements match"
                        text="Try a different search term."
                        action={
                          <button
                            type="button"
                            className="inv-btn inv-btn--ghost"
                            onClick={() => setQuery('')}
                          >
                            Clear search
                          </button>
                        }
                      />
                    )
                  ) : (
                    <div className="inv-table-wrap">
                      <table className="inv-table inv-ledger-table">
                        <thead>
                          <tr>
                            <th scope="col">Date</th>
                            <th scope="col">Item / batch</th>
                            <th scope="col">Movement</th>
                            <th scope="col" className="inv-num">
                              Quantity
                            </th>
                            <th scope="col">Reference</th>
                            <th scope="col">Recorded by</th>
                            <th scope="col">Note</th>
                            {isAdmin && (
                              <th scope="col" className="inv-action-cell">
                                <span className="inv-sr">Actions</span>
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {visibleMovements.map((movement) => {
                            const batch = batches.find((b) => b.id === movement.batch_id);
                            const item = batch ? itemById.get(batch.item_id) : undefined;
                            const meta = MOVEMENT_META[movement.kind];
                            const isIn = meta.direction === 'in';
                            const stamp = formatInventoryStamp(movement.moved_at);
                            const [datePart, timePart] = stamp.split(' ');
                            return (
                              <tr key={movement.id}>
                                <td>
                                  <div className="inv-cell-main">
                                    <span className="inv-cell-title inv-cell-title--sm">
                                      {datePart}
                                    </span>
                                    <span className="inv-cell-sub">{timePart ?? ''}</span>
                                  </div>
                                </td>
                                <td>
                                  <div className="inv-cell-main">
                                    <span className="inv-cell-title inv-cell-title--sm" dir="auto">
                                      {item ? item.name_ar : '—'}
                                    </span>
                                    <span className="inv-cell-sub">
                                      <span className="inv-mono">{batch?.batch_no ?? '—'}</span>
                                    </span>
                                  </div>
                                </td>
                                <td>
                                  <span className={`inv-chip inv-chip--${meta.tone}`}>
                                    {meta.en}
                                  </span>
                                </td>
                                <td className="inv-num">
                                  <span className={`inv-qty ${isIn ? 'is-in' : 'is-out'}`}>
                                    {movementSigned(movement.kind, movement.qty)}
                                  </span>
                                  <small className="inv-unit" dir="auto">
                                    {item?.unit ?? ''}
                                  </small>
                                </td>
                                <td>
                                  {movement.ref_no ? (
                                    <span className="inv-ref" dir="auto">
                                      {movement.ref_no}
                                    </span>
                                  ) : (
                                    <span className="inv-dash">—</span>
                                  )}
                                </td>
                                <td>
                                  <span
                                    className="inv-user"
                                    title={movement.created_by ?? undefined}
                                  >
                                    {movement.created_by
                                      ? movement.created_by.split('@')[0]
                                      : '—'}
                                  </span>
                                </td>
                                <td>
                                  {movement.note ? (
                                    <span className="inv-note-cell" dir="auto">
                                      {movement.note}
                                    </span>
                                  ) : (
                                    <span className="inv-dash">—</span>
                                  )}
                                </td>
                                {isAdmin && (
                                  <td className="inv-action-cell">
                                    <div className="inv-row-actions">
                                      <button
                                        type="button"
                                        className="inv-trace-btn"
                                        onClick={() => {
                                          setPendingDeleteMovementId(null);
                                          setDialog({ type: 'movement-edit', movement });
                                        }}
                                        aria-label={`Edit movement ${meta.en} of batch ${batch?.batch_no ?? ''}`}
                                      >
                                        <InvIcon name="edit" />
                                        <span>Edit</span>
                                      </button>
                                      <button
                                        type="button"
                                        className={`inv-trace-btn${
                                          pendingDeleteMovementId === movement.id ? ' is-danger' : ''
                                        }`}
                                        onClick={() => void handleDeleteMovement(movement)}
                                        disabled={deletingMovementId === movement.id}
                                        aria-label={`Delete movement ${meta.en} of batch ${batch?.batch_no ?? ''}`}
                                      >
                                        <InvIcon name="close" />
                                        <span>
                                          {deletingMovementId === movement.id
                                            ? 'Deleting…'
                                            : pendingDeleteMovementId === movement.id
                                              ? 'Confirm delete'
                                              : 'Delete'}
                                        </span>
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {tab === 'master' && (
              <div
                id="inv-panel-master"
                role="tabpanel"
                aria-labelledby="inv-tab-master"
                className="inv-master-grid"
              >
                <section className="inv-card inv-master-card" aria-label="Items master data">
                  <div className="inv-stock-head">
                    <div className="inv-card-title-row">
                      <h2>Items</h2>
                      <span className="inv-count">{visibleItems.length}</span>
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        className="inv-btn inv-btn--ghost inv-btn--sm"
                        onClick={() => setDialog({ type: 'item', item: null })}
                      >
                        <InvIcon name="plus" />
                        Add item
                      </button>
                    )}
                  </div>

                  {visibleItems.length === 0 ? (
                    items.length === 0 ? (
                      <EmptyState
                        icon="box"
                        title="No items yet"
                        text="Add finished products, raw materials and packaging with their SKUs, units and reorder points. Batches can only be opened for items you define here."
                        action={
                          canWrite ? (
                            <button
                              type="button"
                              className="inv-btn inv-btn--primary"
                              onClick={() => setDialog({ type: 'item', item: null })}
                            >
                              <InvIcon name="plus" />
                              Add first item
                            </button>
                          ) : undefined
                        }
                      />
                    ) : (
                      <EmptyState
                        icon="search"
                        title="No items match"
                        text="Try a different search term."
                        action={
                          <button
                            type="button"
                            className="inv-btn inv-btn--ghost"
                            onClick={() => setQuery('')}
                          >
                            Clear search
                          </button>
                        }
                      />
                    )
                  ) : (
                    <div className="inv-table-wrap">
                      <table className="inv-table inv-master-table">
                        <thead>
                          <tr>
                            <th scope="col">SKU</th>
                            <th scope="col">Item</th>
                            <th scope="col">Type</th>
                            <th scope="col">Unit</th>
                            <th scope="col" className="inv-num">
                              Reorder pt
                            </th>
                            <th scope="col">Status</th>
                            {canWrite && (
                              <th scope="col">
                                <span className="inv-sr">Actions</span>
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {visibleItems.map((item) => {
                            const kindMeta = ITEM_KIND_META[item.kind];
                            return (
                              <tr key={item.id}>
                                <td>
                                  <span className="inv-mono inv-batch-code">{item.sku}</span>
                                </td>
                                <td>
                                  <div className="inv-cell-main">
                                    <span className="inv-cell-title inv-cell-title--sm" dir="auto">
                                      {item.name_ar}
                                    </span>
                                    {(item.name_en || item.notes) && (
                                      <span
                                        className="inv-cell-sub inv-cell-sub--clamp"
                                        dir="auto"
                                        title={item.notes || item.name_en}
                                      >
                                        {item.name_en || item.notes}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td>
                                  <span className={`inv-chip inv-chip--${kindMeta.tone}`}>
                                    {kindMeta.en}
                                  </span>
                                </td>
                                <td>
                                  <span dir="auto">{item.unit}</span>
                                </td>
                                <td className="inv-num">
                                  {item.reorder_point > 0 ? (
                                    formatQty(item.reorder_point)
                                  ) : (
                                    <span className="inv-dash">—</span>
                                  )}
                                </td>
                                <td>
                                  <span
                                    className={`inv-chip inv-chip--${item.active ? 'green' : 'gray'}`}
                                  >
                                    {item.active ? 'Active' : 'Inactive'}
                                  </span>
                                </td>
                                {canWrite && (
                                  <td className="inv-action-cell">
                                    <button
                                      type="button"
                                      className="inv-row-edit"
                                      onClick={() => setDialog({ type: 'item', item })}
                                      aria-label={`Edit item ${item.name_ar}`}
                                    >
                                      <InvIcon name="edit" />
                                      <span>Edit</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="inv-card inv-master-card" aria-label="Warehouses master data">
                  <div className="inv-stock-head">
                    <div className="inv-card-title-row">
                      <h2>Warehouses</h2>
                      <span className="inv-count">{visibleWarehouses.length}</span>
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        className="inv-btn inv-btn--ghost inv-btn--sm"
                        onClick={() => setDialog({ type: 'warehouse', warehouse: null })}
                      >
                        <InvIcon name="plus" />
                        Add warehouse
                      </button>
                    )}
                  </div>

                  {visibleWarehouses.length === 0 ? (
                    warehouses.length === 0 ? (
                      <EmptyState
                        icon="layers"
                        title="No warehouses yet"
                        text="Create storage locations such as raw materials, finished goods and packaging."
                        action={
                          canWrite ? (
                            <button
                              type="button"
                              className="inv-btn inv-btn--primary"
                              onClick={() =>
                                setDialog({ type: 'warehouse', warehouse: null })
                              }
                            >
                              <InvIcon name="plus" />
                              Add first warehouse
                            </button>
                          ) : undefined
                        }
                      />
                    ) : (
                      <EmptyState
                        icon="search"
                        title="No warehouses match"
                        text="Try a different search term."
                        action={
                          <button
                            type="button"
                            className="inv-btn inv-btn--ghost"
                            onClick={() => setQuery('')}
                          >
                            Clear search
                          </button>
                        }
                      />
                    )
                  ) : (
                    <div className="inv-table-wrap">
                      <table className="inv-table inv-master-table inv-warehouse-table">
                        <thead>
                          <tr>
                            <th scope="col">Code</th>
                            <th scope="col">Warehouse</th>
                            <th scope="col">Kind</th>
                            <th scope="col">Status</th>
                            {canWrite && (
                              <th scope="col">
                                <span className="inv-sr">Actions</span>
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {visibleWarehouses.map((warehouse) => {
                            const kindMeta = WAREHOUSE_KIND_META[warehouse.kind];
                            return (
                              <tr key={warehouse.id}>
                                <td>
                                  <span className="inv-mono inv-batch-code">
                                    {warehouse.code}
                                  </span>
                                </td>
                                <td>
                                  <div className="inv-cell-main">
                                    <span className="inv-cell-title inv-cell-title--sm" dir="auto">
                                      {warehouse.name_ar}
                                    </span>
                                    {warehouse.name_en && (
                                      <span className="inv-cell-sub" dir="auto">
                                        {warehouse.name_en}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td>
                                  <span className={`inv-chip inv-chip--${kindMeta.tone}`}>
                                    {kindMeta.en}
                                  </span>
                                </td>
                                <td>
                                  <span
                                    className={`inv-chip inv-chip--${warehouse.active ? 'green' : 'gray'}`}
                                  >
                                    {warehouse.active ? 'Active' : 'Inactive'}
                                  </span>
                                </td>
                                {canWrite && (
                                  <td className="inv-action-cell">
                                    <button
                                      type="button"
                                      className="inv-row-edit"
                                      onClick={() =>
                                        setDialog({ type: 'warehouse', warehouse })
                                      }
                                      aria-label={`Edit warehouse ${warehouse.name_ar}`}
                                    >
                                      <InvIcon name="edit" />
                                      <span>Edit</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}
          </section>
        </>
      )}

      {dialog?.type === 'item' && (
        <ItemDialog
          item={dialog.item}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}
      {dialog?.type === 'warehouse' && (
        <WarehouseDialog
          warehouse={dialog.warehouse}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}
      {dialog?.type === 'batch' && (
        <BatchDialog
          batch={dialog.batch}
          item={itemById.get(dialog.batch.item_id)}
          warehouse={warehouseById.get(dialog.batch.warehouse_id)}
          isAdmin={isAdmin}
          items={items}
          warehouses={warehouses}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}
      {dialog?.type === 'movement' && (
        <MovementDialog
          batches={scopedBatches}
          items={items}
          warehouses={warehouses}
          initialBatchId={dialog.batchId}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}
      {dialog?.type === 'movement-edit' && (
        <MovementEditDialog
          movement={dialog.movement}
          batch={batches.find((entry) => entry.id === dialog.movement.batch_id)}
          item={itemById.get(
            batches.find((entry) => entry.id === dialog.movement.batch_id)?.item_id ?? ''
          )}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}
      {dialog?.type === 'label' && (
        <LabelDialog
          batch={dialog.batch}
          item={itemById.get(dialog.batch.item_id)}
          warehouse={warehouseById.get(dialog.batch.warehouse_id)}
          traceUrl={publicTraceUrl(
            dialog.batch.public_code,
            typeof window !== 'undefined'
              ? window.location.origin + window.location.pathname
              : ''
          )}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
};
