import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ModalDialog } from '../modals/ModalDialog.tsx';
import { InvIcon } from './icons.tsx';
import { QrCode } from './QrCode.tsx';
import {
  BATCH_STATUSES,
  BATCH_STATUS_META,
  ITEM_KINDS,
  ITEM_KIND_META,
  MOVEMENT_KINDS,
  MOVEMENT_META,
  WAREHOUSE_KINDS,
  WAREHOUSE_KIND_META,
  expiryState,
  formatInventoryDate,
  formatInventoryStamp,
  formatQty,
  inventoryErrorMessage,
  itemDisplayName,
  parseInventoryNumber,
  warehouseDisplayName,
} from '../../domain/inventory.ts';
import type {
  InventoryBatch,
  InventoryItem,
  InventoryMovement,
  InventoryWarehouse,
  ItemKind,
  MovementKind,
  WarehouseKind,
} from '../../domain/inventory.ts';
import { dateISO } from '../../domain/tz.ts';
import {
  createBatchWithMovement,
  createItem,
  createMovement,
  createWarehouse,
  updateBatchDetails,
  updateItem,
  updateMovement,
  updateWarehouse,
} from '../../api/inventory.ts';
import type { ItemInput, WarehouseInput } from '../../api/inventory.ts';

/** Result passed to the page after a successful write. */
export interface SavedOutcome {
  message: string;
  /** Batch to keep selected in the trace panel (new or affected batch). */
  batchId?: string;
}

const MONEY_LIMIT = 999999999999.99;

// ---------------------------------------------------------------------------
// Shared dialog shell
// ---------------------------------------------------------------------------

const InvSheet: React.FC<{
  kicker: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  error: string;
  submitLabel: string;
  busy?: boolean;
  submitDisabled?: boolean;
  wide?: boolean;
  children: React.ReactNode;
}> = ({
  kicker,
  title,
  subtitle,
  onClose,
  onSubmit,
  error,
  submitLabel,
  busy = false,
  submitDisabled = false,
  wide = false,
  children,
}) => (
  <ModalDialog isOpen onClose={onClose} ariaLabel={title} className="inv-dialog">
    <form
      className={`sheet inv-sheet${wide ? ' inv-sheet--wide' : ''}`}
      onSubmit={onSubmit}
      noValidate
    >
      <div className="inv-sheet-head">
        <div>
          <span className="inv-sheet-kicker">{kicker}</span>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button
          type="button"
          className="inv-icon-btn"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <InvIcon name="close" />
        </button>
      </div>
      <div className="inv-sheet-body">{children}</div>
      {error && (
        <div className="inv-form-error" role="alert">
          <InvIcon name="alert" />
          <span>{error}</span>
        </div>
      )}
      <div className="inv-sheet-foot">
        <button
          type="button"
          className="inv-btn inv-btn--ghost"
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="inv-btn inv-btn--primary"
          disabled={busy || submitDisabled}
        >
          {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  </ModalDialog>
);

// ---------------------------------------------------------------------------
// Item dialog
// ---------------------------------------------------------------------------

export const ItemDialog: React.FC<{
  item: InventoryItem | null;
  onClose: () => void;
  onSaved: (outcome: SavedOutcome) => void;
}> = ({ item, onClose, onSaved }) => {
  const [sku, setSku] = useState(item?.sku ?? '');
  const [nameAr, setNameAr] = useState(item?.name_ar ?? '');
  const [nameEn, setNameEn] = useState(item?.name_en ?? '');
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? 'finished');
  const [unit, setUnit] = useState(item?.unit ?? '');
  const [reorderRaw, setReorderRaw] = useState(item ? String(item.reorder_point) : '0');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [active, setActive] = useState(item ? item.active : true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError('');

    const cleanSku = sku.trim().toUpperCase();
    const cleanNameAr = nameAr.trim();
    const cleanNameEn = nameEn.trim();
    const cleanUnit = unit.trim();
    const reorder = reorderRaw.trim() === '' ? 0 : parseInventoryNumber(reorderRaw);

    if (cleanSku.length < 2 || cleanSku.length > 40) {
      setError('SKU must be 2–40 characters.');
      return;
    }
    if (!cleanNameAr) {
      setError('Arabic name is required.');
      return;
    }
    if (cleanNameAr.length > 140 || cleanNameEn.length > 140) {
      setError('Names must be 140 characters or fewer.');
      return;
    }
    if (cleanUnit.length < 1 || cleanUnit.length > 24) {
      setError('Unit must be 1–24 characters (for example carton, litre, kg).');
      return;
    }
    if (!Number.isFinite(reorder) || reorder < 0 || reorder > MONEY_LIMIT) {
      setError('Reorder point must be zero or a positive number.');
      return;
    }
    if (notes.trim().length > 500) {
      setError('Notes must be 500 characters or fewer.');
      return;
    }

    const input: ItemInput = {
      sku: cleanSku,
      name_ar: cleanNameAr,
      name_en: cleanNameEn,
      kind,
      unit: cleanUnit,
      reorder_point: reorder,
      notes: notes.trim(),
      active,
    };

    setBusy(true);
    try {
      if (item) {
        await updateItem(item.id, input);
        onSaved({ message: `Item “${cleanNameAr}” updated.` });
      } else {
        await createItem(input);
        onSaved({ message: `Item “${cleanNameAr}” added.` });
      }
    } catch (err) {
      setError(inventoryErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <InvSheet
      kicker="Master data · item"
      title={item ? 'Edit item' : 'Add item'}
      subtitle="Products and materials that can hold batch stock."
      onClose={onClose}
      onSubmit={submit}
      error={error}
      submitLabel={item ? 'Save changes' : 'Add item'}
      busy={busy}
    >
      <div className="inv-form-grid">
        <label className="inv-field">
          <span className="inv-field-label">
            SKU <i>*</i>
          </span>
          <input
            className="inv-input inv-input--code"
            name="sku"
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            placeholder="e.g. FG-500"
            maxLength={40}
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
          <span className="inv-field-hint">2–40 characters · saved in uppercase</span>
        </label>
        <label className="inv-field">
          <span className="inv-field-label">
            Type <i>*</i>
          </span>
          <select
            className="inv-select"
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as ItemKind)}
          >
            {ITEM_KINDS.map((k) => (
              <option key={k} value={k}>
                {ITEM_KIND_META[k].en}
              </option>
            ))}
          </select>
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">
            Name (Arabic) <i>*</i>
          </span>
          <input
            className="inv-input"
            name="name_ar"
            dir="auto"
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
            placeholder="Enter the Arabic product name"
            maxLength={140}
          />
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">Name (English)</span>
          <input
            className="inv-input"
            name="name_en"
            dir="auto"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            placeholder="Optional English name"
            maxLength={140}
          />
        </label>
        <label className="inv-field">
          <span className="inv-field-label">
            Unit <i>*</i>
          </span>
          <input
            className="inv-input"
            name="unit"
            dir="auto"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="carton · bottle · kg · litre"
            maxLength={24}
          />
        </label>
        <label className="inv-field">
          <span className="inv-field-label">Reorder point</span>
          <input
            className="inv-input"
            name="reorder_point"
            type="text"
            inputMode="decimal"
            dir="ltr"
            value={reorderRaw}
            onChange={(e) => setReorderRaw(e.target.value)}
            placeholder="0 = no alert"
          />
          <span className="inv-field-hint">Total across all batches; 0 disables the low-stock alert.</span>
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">Notes</span>
          <textarea
            className="inv-textarea"
            name="notes"
            dir="auto"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            placeholder="Optional specifications or handling notes"
          />
        </label>
        {item && (
          <label className="inv-check-row inv-field--full">
            <input
              type="checkbox"
              name="active"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            <span>
              <b>Active item</b>
              <small>Inactive items stay in history and can still be edited.</small>
            </span>
          </label>
        )}
      </div>
    </InvSheet>
  );
};

// ---------------------------------------------------------------------------
// Warehouse dialog
// ---------------------------------------------------------------------------

export const WarehouseDialog: React.FC<{
  warehouse: InventoryWarehouse | null;
  onClose: () => void;
  onSaved: (outcome: SavedOutcome) => void;
}> = ({ warehouse, onClose, onSaved }) => {
  const [code, setCode] = useState(warehouse?.code ?? '');
  const [nameAr, setNameAr] = useState(warehouse?.name_ar ?? '');
  const [nameEn, setNameEn] = useState(warehouse?.name_en ?? '');
  const [kind, setKind] = useState<WarehouseKind>(warehouse?.kind ?? 'general');
  const [active, setActive] = useState(warehouse ? warehouse.active : true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError('');

    const cleanCode = code.trim().toUpperCase();
    const cleanNameAr = nameAr.trim();
    const cleanNameEn = nameEn.trim();

    if (cleanCode.length < 2 || cleanCode.length > 20) {
      setError('Warehouse code must be 2–20 characters.');
      return;
    }
    if (!cleanNameAr) {
      setError('Arabic name is required.');
      return;
    }
    if (cleanNameAr.length > 100 || cleanNameEn.length > 100) {
      setError('Names must be 100 characters or fewer.');
      return;
    }

    const input: WarehouseInput = {
      code: cleanCode,
      name_ar: cleanNameAr,
      name_en: cleanNameEn,
      kind,
      active,
    };

    setBusy(true);
    try {
      if (warehouse) {
        await updateWarehouse(warehouse.id, input);
        onSaved({ message: `Warehouse “${cleanNameAr}” updated.` });
      } else {
        await createWarehouse(input);
        onSaved({ message: `Warehouse “${cleanNameAr}” added.` });
      }
    } catch (err) {
      setError(inventoryErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <InvSheet
      kicker="Master data · warehouse"
      title={warehouse ? 'Edit warehouse' : 'Add warehouse'}
      subtitle="Storage locations that hold batches."
      onClose={onClose}
      onSubmit={submit}
      error={error}
      submitLabel={warehouse ? 'Save changes' : 'Add warehouse'}
      busy={busy}
    >
      <div className="inv-form-grid">
        <label className="inv-field">
          <span className="inv-field-label">
            Code <i>*</i>
          </span>
          <input
            className="inv-input inv-input--code"
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. FG"
            maxLength={20}
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
          <span className="inv-field-hint">2–20 characters · saved in uppercase</span>
        </label>
        <label className="inv-field">
          <span className="inv-field-label">
            Kind <i>*</i>
          </span>
          <select
            className="inv-select"
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as WarehouseKind)}
          >
            {WAREHOUSE_KINDS.map((k) => (
              <option key={k} value={k}>
                {WAREHOUSE_KIND_META[k].en}
              </option>
            ))}
          </select>
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">
            Name (Arabic) <i>*</i>
          </span>
          <input
            className="inv-input"
            name="name_ar"
            dir="auto"
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
            placeholder="Enter the Arabic warehouse name"
            maxLength={100}
          />
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">Name (English)</span>
          <input
            className="inv-input"
            name="name_en"
            dir="auto"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            placeholder="Optional English name"
            maxLength={100}
          />
        </label>
        {warehouse && (
          <label className="inv-check-row inv-field--full">
            <input
              type="checkbox"
              name="active"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            <span>
              <b>Active warehouse</b>
              <small>Hidden from new-batch selection when inactive; existing stock stays traceable.</small>
            </span>
          </label>
        )}
      </div>
    </InvSheet>
  );
};

// ---------------------------------------------------------------------------
// Batch status / details dialog
// ---------------------------------------------------------------------------

export const BatchDialog: React.FC<{
  batch: InventoryBatch;
  item: InventoryItem | undefined;
  warehouse: InventoryWarehouse | undefined;
  /** Administrators may also correct item, warehouse and batch number. */
  isAdmin?: boolean;
  items?: InventoryItem[];
  warehouses?: InventoryWarehouse[];
  onClose: () => void;
  onSaved: (outcome: SavedOutcome) => void;
}> = ({ batch, item, warehouse, isAdmin = false, items = [], warehouses = [], onClose, onSaved }) => {
  const [status, setStatus] = useState(batch.status);
  const [productionDate, setProductionDate] = useState(batch.production_date ?? '');
  const [expiryDate, setExpiryDate] = useState(batch.expiry_date ?? '');
  const [qcRef, setQcRef] = useState(batch.qc_ref);
  const [notes, setNotes] = useState(batch.notes);
  const [itemId, setItemId] = useState(batch.item_id);
  const [warehouseId, setWarehouseId] = useState(batch.warehouse_id);
  const [batchNo, setBatchNo] = useState(batch.batch_no);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const shownItem = isAdmin ? items.find((entry) => entry.id === itemId) ?? item : item;
  const shownWarehouse = isAdmin
    ? warehouses.find((entry) => entry.id === warehouseId) ?? warehouse
    : warehouse;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError('');

    const cleanBatchNo = batchNo.trim().toUpperCase();
    if (isAdmin) {
      if (cleanBatchNo.length < 2 || cleanBatchNo.length > 60) {
        setError('Batch number must be 2–60 characters.');
        return;
      }
      if (!itemId || !items.some((entry) => entry.id === itemId)) {
        setError('Select the item this batch belongs to.');
        return;
      }
      if (!warehouseId || !warehouses.some((entry) => entry.id === warehouseId)) {
        setError('Select the warehouse this batch is stored in.');
        return;
      }
    }
    if (productionDate && expiryDate && expiryDate < productionDate) {
      setError('Expiry date cannot be before the production date.');
      return;
    }
    if (qcRef.trim().length > 80) {
      setError('QC reference must be 80 characters or fewer.');
      return;
    }
    if (notes.trim().length > 500) {
      setError('Notes must be 500 characters or fewer.');
      return;
    }

    setBusy(true);
    try {
      const details = {
        status,
        production_date: productionDate,
        expiry_date: expiryDate,
        qc_ref: qcRef.trim(),
        notes: notes.trim(),
      };
      await updateBatchDetails(
        batch.id,
        isAdmin
          ? { ...details, item_id: itemId, warehouse_id: warehouseId, batch_no: cleanBatchNo }
          : details
      );
      onSaved({
        message: `Batch ${isAdmin ? cleanBatchNo : batch.batch_no} updated.${
          isAdmin && cleanBatchNo !== batch.batch_no ? ' The public trace code did not change.' : ''
        }`,
        batchId: batch.id,
      });
    } catch (err) {
      setError(inventoryErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <InvSheet
      kicker={isAdmin ? 'Administrator · batch override' : 'Batch control · status & details'}
      title={`Batch ${batch.batch_no}`}
      subtitle={
        isAdmin
          ? 'Administrators can correct the item, warehouse and batch number. Quantity stays derived from the movement ledger, and the public trace code never changes.'
          : 'Identity and quantity are locked. Corrections to quantity are made with new movements.'
      }
      onClose={onClose}
      onSubmit={submit}
      error={error}
      submitLabel="Save changes"
      busy={busy}
    >
      <div className="inv-identity-box">
        <div>
          <span>Item</span>
          <b dir="auto">{shownItem ? itemDisplayName(shownItem) || '—' : '—'}</b>
          <small>{shownItem ? shownItem.sku : ''}</small>
        </div>
        <div>
          <span>Warehouse</span>
          <b dir="auto">{shownWarehouse ? warehouseDisplayName(shownWarehouse) || '—' : '—'}</b>
          <small>{shownWarehouse ? shownWarehouse.code : ''}</small>
        </div>
        <div>
          <span>On hand</span>
          <b>
            {formatQty(batch.qty_on_hand)} <em>{item?.unit ?? ''}</em>
          </b>
          <small>Last updated {new Date(batch.updated_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}</small>
        </div>
      </div>

      <div className="inv-form-grid">
        <label className="inv-field">
          <span className="inv-field-label">Status</span>
          <select
            className="inv-select"
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as InventoryBatch['status'])}
          >
            {BATCH_STATUSES.map((s) => (
              <option key={s} value={s}>
                {BATCH_STATUS_META[s].en}
              </option>
            ))}
          </select>
          <span className="inv-field-hint">Only Available batches can be issued.</span>
        </label>
        {isAdmin ? (
          <>
            <label className="inv-field">
              <span className="inv-field-label">Item</span>
              <select
                className="inv-select"
                name="batch_item"
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
              >
                {!items.some((entry) => entry.id === itemId) && (
                  <option value={itemId}>{batch.batch_no} · current item</option>
                )}
                {items.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.sku} · {itemDisplayName(entry)}
                  </option>
                ))}
              </select>
              <span className="inv-field-hint">Corrects which product this batch belongs to.</span>
            </label>
            <label className="inv-field">
              <span className="inv-field-label">Warehouse</span>
              <select
                className="inv-select"
                name="batch_warehouse"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
              >
                {!warehouses.some((entry) => entry.id === warehouseId) && (
                  <option value={warehouseId}>Current warehouse</option>
                )}
                {warehouses.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.code} · {warehouseDisplayName(entry)}
                  </option>
                ))}
              </select>
              <span className="inv-field-hint">Moves the whole batch and its ledger together.</span>
            </label>
            <label className="inv-field">
              <span className="inv-field-label">
                Batch number <i>*</i>
              </span>
              <input
                className="inv-input inv-input--code"
                name="batch_no"
                value={batchNo}
                onChange={(e) => setBatchNo(e.target.value)}
                maxLength={60}
                autoComplete="off"
                spellCheck={false}
              />
              <span className="inv-field-hint">
                2–60 characters · saved uppercase · public trace code stays the same
              </span>
            </label>
            <div className="inv-field inv-field--full">
              <span className="inv-field-label">Quantity</span>
              <div className="inv-locked">
                <InvIcon name="lock" />
                <span>
                  On hand {formatQty(batch.qty_on_hand)} {shownItem?.unit ?? ''} · derived from
                  the ledger, corrected only by editing movements
                </span>
              </div>
            </div>
          </>
        ) : (
          <div className="inv-field">
            <span className="inv-field-label">Locked fields</span>
            <div className="inv-locked">
              <InvIcon name="lock" />
              <span>Item, warehouse, batch number &amp; quantity</span>
            </div>
          </div>
        )}
        <label className="inv-field">
          <span className="inv-field-label">Production date</span>
          <input
            className="inv-input inv-input--date"
            name="production_date"
            type="date"
            value={productionDate}
            max="2100-12-31"
            onChange={(e) => setProductionDate(e.target.value)}
          />
        </label>
        <label className="inv-field">
          <span className="inv-field-label">Expiry date</span>
          <input
            className="inv-input inv-input--date"
            name="expiry_date"
            type="date"
            value={expiryDate}
            max="2100-12-31"
            onChange={(e) => setExpiryDate(e.target.value)}
          />
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">QC reference</span>
          <input
            className="inv-input"
            name="qc_ref"
            dir="auto"
            value={qcRef}
            onChange={(e) => setQcRef(e.target.value)}
            placeholder="QC report / release number"
            maxLength={80}
          />
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">Batch notes</span>
          <textarea
            className="inv-textarea"
            name="notes"
            dir="auto"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            placeholder="Optional notes"
          />
        </label>
      </div>
    </InvSheet>
  );
};

// ---------------------------------------------------------------------------
// Movement dialog (existing batch OR new batch + first movement)
// ---------------------------------------------------------------------------

export const MovementDialog: React.FC<{
  batches: InventoryBatch[];
  items: InventoryItem[];
  warehouses: InventoryWarehouse[];
  initialBatchId?: string;
  onClose: () => void;
  onSaved: (outcome: SavedOutcome) => void;
}> = ({ batches, items, warehouses, initialBatchId, onClose, onSaved }) => {
  const today = dateISO(Date.now());
  const [kind, setKind] = useState<MovementKind>('receipt');
  const [mode, setMode] = useState<'existing' | 'new'>(() =>
    initialBatchId ? 'existing' : batches.length === 0 ? 'new' : 'existing'
  );
  const [selectedBatchId, setSelectedBatchId] = useState(initialBatchId ?? '');
  const [itemId, setItemId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [productionDate, setProductionDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [qcRef, setQcRef] = useState('');
  const [batchNotes, setBatchNotes] = useState('');
  const [qtyRaw, setQtyRaw] = useState('');
  const [refNo, setRefNo] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const warehouseById = useMemo(
    () => new Map(warehouses.map((warehouse) => [warehouse.id, warehouse])),
    [warehouses]
  );
  const activeItems = useMemo(
    () =>
      items
        .filter((item) => item.active)
        .slice()
        .sort((a, b) => itemDisplayName(a).localeCompare(itemDisplayName(b), 'en')),
    [items]
  );
  const activeWarehouses = useMemo(
    () =>
      warehouses
        .filter((warehouse) => warehouse.active)
        .slice()
        .sort((a, b) => a.code.localeCompare(b.code)),
    [warehouses]
  );

  const direction = MOVEMENT_META[kind].direction;
  const inbound = direction === 'in';

  /** A batch may receive this movement (and stock exists for outbound draws). */
  const batchAllowed = (batch: InventoryBatch, forKind: MovementKind): boolean => {
    const meta = MOVEMENT_META[forKind];
    if (meta.direction === 'out' && batch.qty_on_hand <= 0) return false;
    if (forKind === 'issue') {
      if (batch.status !== 'available') return false;
      if (expiryState(batch, today) === 'expired') return false;
    }
    return true;
  };

  const allowedBatches = useMemo(
    () =>
      batches
        .filter((batch) => itemById.has(batch.item_id) && batchAllowed(batch, kind))
        .slice()
        .sort((a, b) => {
      const an = itemDisplayName(itemById.get(a.item_id));
      const bn = itemDisplayName(itemById.get(b.item_id));
          return an.localeCompare(bn, 'ar') || a.batch_no.localeCompare(b.batch_no);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [batches, items, kind]
  );

  const selectedBatch = allowedBatches.find((batch) => batch.id === selectedBatchId) ?? null;
  const selectedItem = selectedBatch ? itemById.get(selectedBatch.item_id) : undefined;
  const selectedWarehouse = selectedBatch
    ? warehouseById.get(selectedBatch.warehouse_id)
    : undefined;

  const changeKind = (next: MovementKind) => {
    setKind(next);
    setError('');
    const nextOutbound = MOVEMENT_META[next].direction === 'out';
    if (nextOutbound) setMode('existing');
    if (selectedBatchId) {
      const batch = batches.find((b) => b.id === selectedBatchId);
      if (!batch || !batchAllowed(batch, next)) setSelectedBatchId('');
    }
  };

  const changeMode = (next: 'existing' | 'new') => {
    setMode(next);
    setError('');
  };

  const noSource =
    mode === 'existing' && allowedBatches.length === 0
      ? inbound
        ? 'There are no batches yet. Switch to “New batch” to open the first one.'
        : kind === 'issue'
          ? 'No Available, in-date batches with stock. Release a batch or use a different movement.'
          : 'No batches with stock to draw from.'
      : '';
  const noItem = mode === 'new' && activeItems.length === 0;
  const noWarehouse = mode === 'new' && activeWarehouses.length === 0;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError('');

    const qtyNum = parseInventoryNumber(qtyRaw);
    if (!qtyRaw.trim()) {
      setError('Enter the movement quantity.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Quantity must be a number greater than zero.');
      return;
    }
    if (qtyNum > MONEY_LIMIT) {
      setError('Quantity is too large.');
      return;
    }
    if (refNo.trim().length > 80) {
      setError('Reference must be 80 characters or fewer.');
      return;
    }
    if (note.trim().length > 500) {
      setError('Note must be 500 characters or fewer.');
      return;
    }

    if (mode === 'existing') {
      if (!selectedBatchId) {
        setError('Select the batch for this movement.');
        return;
      }
      const batch = batches.find((b) => b.id === selectedBatchId);
      if (!batch) {
        setError('The selected batch no longer exists. Reload the page and try again.');
        return;
      }
      if (kind === 'issue') {
        if (batch.status !== 'available') {
          setError('Only Available batches can be issued from. Change the batch status first.');
          return;
        }
        if (expiryState(batch, today) === 'expired') {
          setError('This batch is past its expiry date and cannot be issued.');
          return;
        }
      }
      if (direction === 'out' && qtyNum > batch.qty_on_hand + 1e-9) {
        setError(
          `Quantity exceeds the on-hand balance (${formatQty(batch.qty_on_hand)} ${itemById.get(batch.item_id)?.unit ?? ''}).`
        );
        return;
      }

      setBusy(true);
      try {
        await createMovement({
          batch_id: batch.id,
          kind,
          qty: qtyNum,
          ref_no: refNo.trim(),
          note: note.trim(),
        });
        onSaved({
          message: `${MOVEMENT_META[kind].en} of ${formatQty(qtyNum)} recorded for batch ${batch.batch_no}.`,
          batchId: batch.id,
        });
      } catch (err) {
        setError(inventoryErrorMessage(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    // New batch mode is inbound only.
    if (direction === 'out') {
      setError('Outbound movements cannot open a new batch.');
      return;
    }
    if (noItem) {
      setError('Add an active item in Master data before creating a batch.');
      return;
    }
    if (noWarehouse) {
      setError('Add an active warehouse in Master data before creating a batch.');
      return;
    }
    if (!itemId) {
      setError('Select the item for the new batch.');
      return;
    }
    if (!warehouseId) {
      setError('Select the warehouse for the new batch.');
      return;
    }
    const cleanBatchNo = batchNo.trim().toUpperCase();
    if (cleanBatchNo.length < 2 || cleanBatchNo.length > 60) {
      setError('Batch number must be 2–60 characters.');
      return;
    }
    if (productionDate && expiryDate && expiryDate < productionDate) {
      setError('Expiry date cannot be before the production date.');
      return;
    }
    if (qcRef.trim().length > 80) {
      setError('QC reference must be 80 characters or fewer.');
      return;
    }
    if (batchNotes.trim().length > 500) {
      setError('Batch notes must be 500 characters or fewer.');
      return;
    }

    setBusy(true);
    try {
      const newBatchId = await createBatchWithMovement({
        item_id: itemId,
        warehouse_id: warehouseId,
        batch_no: cleanBatchNo,
        production_date: productionDate,
        expiry_date: expiryDate,
        qc_ref: qcRef.trim(),
        batch_notes: batchNotes.trim(),
        kind,
        qty: qtyNum,
        ref_no: refNo.trim(),
        movement_note: note.trim(),
      });
      if (!newBatchId) {
        setError('The batch was created but no id was returned. Reload the page to verify.');
        return;
      }
      onSaved({
        message: `Batch ${cleanBatchNo} created with an opening ${MOVEMENT_META[kind].en.toLowerCase()} of ${formatQty(qtyNum)}.`,
        batchId: newBatchId,
      });
    } catch (err) {
      setError(inventoryErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitDisabled =
    (mode === 'existing' && allowedBatches.length === 0) ||
    (mode === 'new' && (noItem || noWarehouse));

  return (
    <InvSheet
      kicker="Movement ledger · append-only"
      title="Record movement"
      subtitle="Movements never change or disappear — a correction is a new adjustment entry."
      onClose={onClose}
      onSubmit={submit}
      error={error}
      submitLabel={mode === 'new' ? 'Create batch & record' : 'Record movement'}
      busy={busy}
      submitDisabled={submitDisabled}
      wide
    >
      <div className="inv-form-grid">
        <label className="inv-field">
          <span className="inv-field-label">
            Movement type <i>*</i>
          </span>
          <select
            className="inv-select"
            name="kind"
            value={kind}
            onChange={(e) => changeKind(e.target.value as MovementKind)}
          >
            {MOVEMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {MOVEMENT_META[k].en} {MOVEMENT_META[k].direction === 'in' ? '· stock in (+)' : '· stock out (−)'}
              </option>
            ))}
          </select>
        </label>
        {inbound ? (
          <div className="inv-field">
            <span className="inv-field-label">Batch</span>
            <div className="inv-segment" role="group" aria-label="Batch source">
              <button
                type="button"
                className={mode === 'existing' ? 'is-active' : ''}
                aria-pressed={mode === 'existing'}
                onClick={() => changeMode('existing')}
              >
                Existing batch
              </button>
              <button
                type="button"
                className={mode === 'new' ? 'is-active' : ''}
                aria-pressed={mode === 'new'}
                onClick={() => changeMode('new')}
              >
                New batch
              </button>
            </div>
          </div>
        ) : (
          <div className="inv-field">
            <span className="inv-field-label">Batch</span>
            <div className="inv-mode-note">
              Outbound movements always draw from an existing batch.
            </div>
          </div>
        )}
      </div>

      {mode === 'existing' && (
        <div className="inv-form-section">
          <label className="inv-field inv-field--full">
            <span className="inv-field-label">
              Batch <i>*</i>
            </span>
            <select
              className="inv-select"
              name="batch_id"
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              disabled={allowedBatches.length === 0}
            >
              <option value="">Select a batch…</option>
              {allowedBatches.map((batch) => {
                const item = itemById.get(batch.item_id);
                const warehouse = warehouseById.get(batch.warehouse_id);
                return (
                  <option key={batch.id} value={batch.id}>
          {item ? itemDisplayName(item) || '—' : '—'} · {batch.batch_no} · {warehouse?.code ?? '—'} ·{' '}
                    {formatQty(batch.qty_on_hand)} {item?.unit ?? ''}
                    {batch.status !== 'available'
                      ? ` · ${BATCH_STATUS_META[batch.status].en}`
                      : ''}
                  </option>
                );
              })}
            </select>
          </label>
          {noSource && <p className="inv-hint-box">{noSource}</p>}
          {selectedBatch && selectedItem && (
            <div className="inv-picked-batch">
              <span className="inv-picked-dot" aria-hidden="true" />
              <div>
                <b>
                  <span className="inv-mono">{selectedBatch.batch_no}</span> ·{' '}
            <span dir="auto">{itemDisplayName(selectedItem)}</span>
                </b>
                <small dir="auto">
            {selectedWarehouse ? warehouseDisplayName(selectedWarehouse) : '—'} ({selectedWarehouse?.code}) · On hand{' '}
                  {formatQty(selectedBatch.qty_on_hand)} {selectedItem.unit}
                  {selectedBatch.expiry_date
                    ? ` · expires ${selectedBatch.expiry_date}`
                    : ' · no expiry date'}
                </small>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'new' && (
        <div className="inv-form-section">
          <h3 className="inv-form-section-title">New batch</h3>
          {noItem && (
            <p className="inv-hint-box">
              No active items yet. Add an item in Master data first, then come back to open a
              batch.
            </p>
          )}
          {noWarehouse && (
            <p className="inv-hint-box">
              No active warehouses. Activate or add a warehouse in Master data first.
            </p>
          )}
          <div className="inv-form-grid">
            <label className="inv-field">
              <span className="inv-field-label">
                Item <i>*</i>
              </span>
              <select
                className="inv-select"
                name="item_id"
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                disabled={noItem}
              >
                <option value="">Select item…</option>
                {activeItems.map((item) => (
                  <option key={item.id} value={item.id}>
          {itemDisplayName(item)} · {item.sku} ({item.unit})
                  </option>
                ))}
              </select>
            </label>
            <label className="inv-field">
              <span className="inv-field-label">
                Warehouse <i>*</i>
              </span>
              <select
                className="inv-select"
                name="warehouse_id"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                disabled={noWarehouse}
              >
                <option value="">Select warehouse…</option>
                {activeWarehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
          {warehouseDisplayName(warehouse)} · {warehouse.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="inv-field">
              <span className="inv-field-label">
                Batch number <i>*</i>
              </span>
              <input
                className="inv-input inv-input--code"
                name="batch_no"
                value={batchNo}
                onChange={(e) => setBatchNo(e.target.value)}
                placeholder="e.g. B-270101-A"
                maxLength={60}
                autoComplete="off"
                spellCheck={false}
              />
              <span className="inv-field-hint">
                Must be unique per item + warehouse. 2–60 characters.
              </span>
            </label>
            <label className="inv-field">
              <span className="inv-field-label">QC reference</span>
              <input
                className="inv-input"
                name="qc_ref"
                dir="auto"
                value={qcRef}
                onChange={(e) => setQcRef(e.target.value)}
                placeholder="Optional release / QC number"
                maxLength={80}
              />
            </label>
            <label className="inv-field">
              <span className="inv-field-label">Production date</span>
              <input
                className="inv-input inv-input--date"
                name="production_date"
                type="date"
                value={productionDate}
                max="2100-12-31"
                onChange={(e) => setProductionDate(e.target.value)}
              />
            </label>
            <label className="inv-field">
              <span className="inv-field-label">Expiry date</span>
              <input
                className="inv-input inv-input--date"
                name="expiry_date"
                type="date"
                value={expiryDate}
                max="2100-12-31"
                onChange={(e) => setExpiryDate(e.target.value)}
              />
            </label>
            <label className="inv-field inv-field--full">
              <span className="inv-field-label">Batch notes</span>
              <textarea
                className="inv-textarea"
                name="batch_notes"
                dir="auto"
                rows={2}
                value={batchNotes}
                onChange={(e) => setBatchNotes(e.target.value)}
                maxLength={500}
                placeholder="Optional notes about this batch"
              />
            </label>
          </div>
        </div>
      )}

      <div className="inv-form-section">
        <h3 className="inv-form-section-title">Movement details</h3>
        <div className="inv-form-grid">
          <label className="inv-field">
            <span className="inv-field-label">
              Quantity <i>*</i>
            </span>
            <div className="inv-input-affix">
              <input
                className="inv-input"
                name="qty"
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={qtyRaw}
                onChange={(e) => setQtyRaw(e.target.value)}
                placeholder="0"
                autoFocus={mode === 'existing' && allowedBatches.length > 0}
              />
              <span>
                {mode === 'existing' && selectedItem
                  ? selectedItem.unit
                  : mode === 'new'
                    ? 'unit'
                    : 'qty'}
              </span>
            </div>
            <span className="inv-field-hint">
              {inbound ? 'Increases on-hand stock.' : 'Decreases on-hand stock.'} Up to two
              decimals.
            </span>
          </label>
          <label className="inv-field">
            <span className="inv-field-label">Reference no.</span>
            <input
              className="inv-input"
              name="ref_no"
              dir="auto"
              value={refNo}
              onChange={(e) => setRefNo(e.target.value)}
              placeholder="e.g. GRN-1042 · SO-2031 · QC-118"
              maxLength={80}
            />
            <span className="inv-field-hint">Links the movement to a document or order.</span>
          </label>
          <label className="inv-field inv-field--full">
            <span className="inv-field-label">Note</span>
            <textarea
              className="inv-textarea"
              name="note"
              dir="auto"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              placeholder="Why this movement happened (optional)"
            />
          </label>
        </div>
      </div>
    </InvSheet>
  );
};

// ---------------------------------------------------------------------------
// Administrator override: edit one ledger movement
// ---------------------------------------------------------------------------

/**
 * Edits a posted movement (kind, quantity, reference, note). The database
 * recalculates the batch balance from the whole ledger and refuses a negative
 * result; the movement's date and original author stamp are preserved.
 */
export const MovementEditDialog: React.FC<{
  movement: InventoryMovement;
  batch: InventoryBatch | undefined;
  item: InventoryItem | undefined;
  onClose: () => void;
  onSaved: (outcome: SavedOutcome) => void;
}> = ({ movement, batch, item, onClose, onSaved }) => {
  const [kind, setKind] = useState<MovementKind>(movement.kind);
  const [qtyRaw, setQtyRaw] = useState(String(movement.qty));
  const [refNo, setRefNo] = useState(movement.ref_no);
  const [note, setNote] = useState(movement.note);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError('');

    const qtyNum = parseInventoryNumber(qtyRaw);
    if (!qtyRaw.trim() || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError('Quantity must be a number greater than zero.');
      return;
    }
    if (qtyNum > MONEY_LIMIT) {
      setError('Quantity is too large.');
      return;
    }
    if (refNo.trim().length > 80) {
      setError('Reference must be 80 characters or fewer.');
      return;
    }
    if (note.trim().length > 500) {
      setError('Note must be 500 characters or fewer.');
      return;
    }

    setBusy(true);
    try {
      await updateMovement(movement.id, {
        kind,
        qty: qtyNum,
        ref_no: refNo.trim(),
        note: note.trim(),
      });
      onSaved({
        message: `Movement updated to ${MOVEMENT_META[kind].en} · ${movementSignedLabel(kind, qtyNum)}. The batch balance was recalculated from the ledger.${
          batch ? ` (${batch.batch_no})` : ''
        }`,
        batchId: movement.batch_id,
      });
    } catch (err) {
      setError(inventoryErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const meta = MOVEMENT_META[kind];

  return (
    <InvSheet
      kicker="Administrator · movement override"
      title="Edit movement"
      subtitle="Changes are applied as an administrator override. The batch balance is recalculated from the full ledger and can never go negative."
      onClose={onClose}
      onSubmit={submit}
      error={error}
      submitLabel="Save override"
      busy={busy}
    >
      <div className="inv-identity-box">
        <div>
          <span>Item</span>
            <b dir="auto">{item ? itemDisplayName(item) || '—' : '—'}</b>
          <small>{item ? item.sku : ''}</small>
        </div>
        <div>
          <span>Batch</span>
          <b>{batch ? batch.batch_no : '—'}</b>
          <small>On hand now: {batch ? formatQty(batch.qty_on_hand) : '—'} {item?.unit ?? ''}</small>
        </div>
        <div>
          <span>Recorded</span>
          <b>{formatInventoryStamp(movement.moved_at)}</b>
          <small>Date and author are kept from the original entry</small>
        </div>
      </div>

      <div className="inv-form-grid">
        <label className="inv-field">
          <span className="inv-field-label">
            Movement type <i>*</i>
          </span>
          <select
            className="inv-select"
            name="movement_kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as MovementKind)}
          >
            {MOVEMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {MOVEMENT_META[k].en} · {MOVEMENT_META[k].direction === 'in' ? 'stock in (+)' : 'stock out (−)'}
              </option>
            ))}
          </select>
          <span className="inv-field-hint">
            The movement type sets the sign ({meta.direction === 'in' ? 'stock in' : 'stock out'}) applied to the batch.
          </span>
        </label>
        <label className="inv-field">
          <span className="inv-field-label">
            Quantity <i>*</i>
          </span>
          <input
            className="inv-input"
            name="movement_qty"
            type="text"
            inputMode="decimal"
            dir="ltr"
            value={qtyRaw}
            onChange={(e) => setQtyRaw(e.target.value)}
            placeholder="e.g. 100"
            autoComplete="off"
          />
          <span className="inv-field-hint">
            Unit: {item?.unit || '—'} · the sign follows the movement type
          </span>
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">Reference no.</span>
          <input
            className="inv-input"
            name="movement_ref_no"
            dir="auto"
            value={refNo}
            onChange={(e) => setRefNo(e.target.value)}
            placeholder="e.g. WO-100 · SO-2031"
            maxLength={80}
          />
        </label>
        <label className="inv-field inv-field--full">
          <span className="inv-field-label">Note</span>
          <textarea
            className="inv-textarea"
            name="movement_note"
            dir="auto"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Reason for this correction"
          />
        </label>
      </div>
    </InvSheet>
  );
};

function movementSignedLabel(kind: MovementKind, qty: number): string {
  const sign = MOVEMENT_META[kind].direction === 'in' ? '+' : '−';
  return `${sign}${formatQty(qty)}`;
}

// ---------------------------------------------------------------------------
// QR label dialog: label preview, copy count and the printable A4 sheet
// ---------------------------------------------------------------------------

const LABELS_PER_PAGE = 10;

export const LabelDialog: React.FC<{
  batch: InventoryBatch;
  item: InventoryItem | undefined;
  warehouse: InventoryWarehouse | undefined;
  traceUrl: string;
  onClose: () => void;
}> = ({ batch, item, warehouse, traceUrl, onClose }) => {
  const [copiesRaw, setCopiesRaw] = useState('1');
  const copies = Math.min(30, Math.max(1, Math.floor(Number(copiesRaw) || 1)));
  const pages = Math.max(1, Math.ceil(copies / LABELS_PER_PAGE));

  // The label sheet lives in a hidden body-level print copy while this dialog
  // is open (same pattern as the forms workspace). The class only affects
  // @media print, never the screen; it is removed when the dialog closes.
  useEffect(() => {
    document.body.classList.add('has-inv-print');
    return () => {
      document.body.classList.remove('has-inv-print');
    };
  }, []);

  const setCopies = (value: number) => setCopiesRaw(String(Math.min(30, Math.max(1, value))));

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = `RO-Water_labels_${batch.batch_no}`;
    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    try {
      window.print();
    } catch {
      restore();
      return;
    }
    // Some browsers never fire afterprint when the dialog is dismissed early.
    window.setTimeout(restore, 60000);
  };

  const itemName = itemDisplayName(item) || '—';
  const unit = item?.unit ?? '';
  const warehouseName = warehouseDisplayName(warehouse) || '—';
  const warehouseCode = warehouse?.code ?? '';

  return (
    <>
      <InvSheet
        kicker="Batch labels · QR trace"
        title={`Print labels · ${batch.batch_no}`}
        subtitle="Every label carries a QR that opens this batch's public trace page. Staff sign in for the full history."
        onClose={onClose}
        onSubmit={(event) => {
          event.preventDefault();
          handlePrint();
        }}
        error=""
        submitLabel="Print labels"
      >
        <div
          className="inv-label-preview"
          aria-label={`Label preview for batch ${batch.batch_no}`}
        >
          <div className="inv-label-preview-qr">
            <QrCode value={traceUrl} label={`Trace QR for batch ${batch.batch_no}`} />
          </div>
          <div className="inv-label-preview-info">
            <span className="inv-label-preview-brand">RO-WATER · PANORAMA</span>
            <b className="inv-label-preview-batch">{batch.batch_no}</b>
            <span className="inv-label-preview-item" dir="auto">
              {itemName}
            </span>
            <span className="inv-label-preview-meta" dir="auto">
              {formatQty(batch.qty_on_hand)} {unit} · {warehouseName} ({warehouseCode})
            </span>
            <span className="inv-label-preview-dates">
              Prod {formatInventoryDate(batch.production_date)} · Exp{' '}
              {formatInventoryDate(batch.expiry_date)}
            </span>
            <span className="inv-label-preview-code">{batch.public_code}</span>
          </div>
        </div>

        <div className="inv-label-options">
          <label className="inv-field inv-label-copies">
            <span className="inv-field-label">Copies</span>
            <div className="inv-copies-control">
              <button
                type="button"
                onClick={() => setCopies(copies - 1)}
                aria-label="Fewer copies"
                disabled={copies <= 1}
              >
                −
              </button>
              <input
                name="copies"
                type="number"
                inputMode="numeric"
                min={1}
                max={30}
                value={copiesRaw}
                onChange={(event) => {
                  const digits = event.target.value.replace(/[^0-9]/g, '');
                  if (!digits) {
                    setCopiesRaw('');
                    return;
                  }
                  setCopiesRaw(String(Math.min(30, Number(digits))));
                }}
                onBlur={() => setCopiesRaw(String(copies))}
                aria-label="Number of label copies"
              />
              <button
                type="button"
                onClick={() => setCopies(copies + 1)}
                aria-label="More copies"
                disabled={copies >= 30}
              >
                +
              </button>
            </div>
            <span className="inv-field-hint">1–30 labels per print run.</span>
          </label>
          <div className="inv-label-sheet-info">
            <b>
              {copies} {copies === 1 ? 'label' : 'labels'} · {pages} A4{' '}
              {pages === 1 ? 'page' : 'pages'}
            </b>
            <span>
              Each label is 92 × 50 mm, 2 columns × 5 rows per page ({LABELS_PER_PAGE} per
              page). Print at 100% and cut along the dashed guides.
            </span>
          </div>
        </div>
      </InvSheet>

      {typeof document !== 'undefined' &&
        createPortal(
          <div className="inv-print-root" aria-hidden="true">
            {Array.from({ length: pages }, (_, pageIndex) => {
              const onPage = Math.min(
                LABELS_PER_PAGE,
                copies - pageIndex * LABELS_PER_PAGE
              );
              return (
                <div className="inv-label-page" key={pageIndex}>
                  {Array.from({ length: onPage }, (_, labelIndex) => (
                    <div className="inv-label" key={labelIndex}>
                      <div className="inv-label-qr">
                        <QrCode value={traceUrl} label="" />
                      </div>
                      <div className="inv-label-info">
                        <div className="inv-label-brand">RO-WATER · PANORAMA FACTORY</div>
                        <div className="inv-label-batch">{batch.batch_no}</div>
                        <div className="inv-label-item" dir="auto">
                          {itemName}
                        </div>
                        <div className="inv-label-meta" dir="auto">
                          {item?.sku ?? ''} · {warehouseName} ({warehouseCode})
                        </div>
                        <div className="inv-label-row">
                          <span className="inv-label-qty">
                            {formatQty(batch.qty_on_hand)}{' '}
                            <small dir="auto">{unit}</small>
                          </span>
                          <span className="inv-label-qc">{batch.qc_ref}</span>
                        </div>
                        <div className="inv-label-dates">
                          Prod {formatInventoryDate(batch.production_date)} · Exp{' '}
                          {formatInventoryDate(batch.expiry_date)}
                        </div>
                        <div className="inv-label-scan">
                          SCAN TO TRACE · {batch.public_code}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};
