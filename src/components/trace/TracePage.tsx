import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { dateISO } from '../../domain/tz.ts';
import { canEditRole } from '../../domain/roles.ts';
import {
  EFFECTIVE_STATUS_META,
  MOVEMENT_META,
  batchTraceEvents,
  batchTraceUrl,
  daysUntil,
  effectiveBatchStatus,
  formatInventoryDate,
  formatInventoryStamp,
  formatQty,
  movementSigned,
  publicTraceUrl,
} from '../../domain/inventory.ts';
import type { BatchStatus, InventoryMovement } from '../../domain/inventory.ts';
import { fetchInventory, fetchPublicTrace } from '../../api/inventory.ts';
import type { InventorySnapshot, PublicTrace } from '../../api/inventory.ts';
import { InvIcon } from '../inventory/icons.tsx';
import type { InvIconName } from '../inventory/icons.tsx';
import { LabelDialog, MovementDialog } from '../inventory/InventoryDialogs.tsx';
import type { SavedOutcome } from '../inventory/InventoryDialogs.tsx';
import '../inventory/inventory.css';
import './trace.css';

function appBase(): string {
  return typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
}

function expiryHint(
  expiry: string | null,
  today: string
): { text: string; tone: 'ok' | 'warn' | 'bad' } | null {
  if (!expiry) return null;
  const days = daysUntil(expiry, today);
  if (days == null) return null;
  if (days < 0) {
    const n = Math.abs(days);
    const text =
      n === 1
        ? 'منتهي منذ يوم'
        : n === 2
          ? 'منتهي منذ يومين'
          : n <= 10
            ? `منتهي منذ ${n} أيام`
            : `منتهي منذ ${n} يومًا`;
    return { text, tone: 'bad' };
  }
  if (days === 0) return { text: 'ينتهي اليوم', tone: 'warn' };
  const text =
    days === 1
      ? 'متبقي يوم واحد'
      : days === 2
        ? 'متبقي يومان'
        : days <= 10
          ? `متبقي ${days} أيام`
          : `متبقي ${days} يومًا`;
  return { text, tone: days <= 30 ? 'warn' : 'ok' };
}

interface TraceDisplay {
  batchNo: string;
  itemNameAr: string;
  itemNameEn: string;
  unit: string;
  qty: number;
  status: BatchStatus;
  expiry: string | null;
  production: string | null;
  warehouse: string;
  updatedAt: string;
  sku: string;
  qcRef: string;
  notes: string;
}

interface LedgerEntry {
  movement: InventoryMovement;
  balance: number;
}

const STATUS_NOTICE: Partial<
  Record<string, { tone: 'bad' | 'warn' | 'muted'; icon: InvIconName; text: string }>
> = {
  expired: {
    tone: 'bad',
    icon: 'alert',
    text: 'انتهت صلاحية هذه التشغيلة — لا يتم صرفها أو بيعها.',
  },
  blocked: {
    tone: 'bad',
    icon: 'lock',
    text: 'هذه التشغيلة محجوزة حاليًا ولا يتم الصرف منها.',
  },
  quarantine: {
    tone: 'warn',
    icon: 'clock',
    text: 'هذه التشغيلة تحت الفحص وبانتظار اعتماد الجودة.',
  },
  empty: {
    tone: 'muted',
    icon: 'box',
    text: 'تم صرف كامل كمية هذه التشغيلة.',
  },
  expiring: {
    tone: 'warn',
    icon: 'clock',
    text: 'قرب انتهاء الصلاحية — يرجى مراجعة المخزون.',
  },
};

const TraceCard: React.FC<{
  data: TraceDisplay;
  today: string;
  staff: boolean;
  canWrite: boolean;
  ledger: LedgerEntry[];
  base: string;
  onMovement: () => void;
  onLabels: () => void;
  onInventory: () => void;
}> = ({ data, today, staff, canWrite, ledger, base, onMovement, onLabels, onInventory }) => {
  const statusKey = effectiveBatchStatus(
    { qty_on_hand: data.qty, status: data.status, expiry_date: data.expiry },
    today
  );
  const statusMeta = EFFECTIVE_STATUS_META[statusKey];
  const hint = expiryHint(data.expiry, today);
  const notice = STATUS_NOTICE[statusKey];

  return (
    <article className="tr-card tr-card--trace" aria-label={`تتبع التشغيلة ${data.batchNo}`}>
      <section className={`tr-hero tr-hero--${statusKey}`}>
        <div className="tr-hero-top">
          <span className="tr-kicker">
            <InvIcon name="trace" />
            تتبع التشغيلة · BATCH TRACE
          </span>
          <span className={`tr-status tr-status--${statusMeta.tone}`}>{statusMeta.ar}</span>
        </div>

        <h1 className="tr-item" dir="auto">
          {data.itemNameAr || '—'}
        </h1>
        {data.itemNameEn && (
          <p className="tr-item-en" dir="ltr">
            {data.itemNameEn}
          </p>
        )}

        <div className="tr-batch-row">
          <span>رقم التشغيلة</span>
          <b className="tr-batch" dir="ltr">
            {data.batchNo}
          </b>
        </div>

        <div className="tr-hero-bottom">
          <div className="tr-qty">
            <small>الكمية المسجلة</small>
            <div>
              <strong>{formatQty(data.qty)}</strong>
              <span dir="auto">{data.unit}</span>
            </div>
          </div>
          <span className="tr-verified">
            <InvIcon name="check" />
            بيانات من نظام المخزون
          </span>
        </div>
      </section>

      <section className="tr-body">
        {notice && (
          <div className={`tr-alert tr-alert--${notice.tone}`} role="status">
            <InvIcon name={notice.icon} />
            <span>{notice.text}</span>
          </div>
        )}

        <dl className="tr-meta">
          <div>
            <dt>تاريخ الإنتاج</dt>
            <dd>{formatInventoryDate(data.production)}</dd>
          </div>
          <div>
            <dt>تاريخ الصلاحية</dt>
            <dd>
              {formatInventoryDate(data.expiry)}
              {hint && <small className={`tr-hint--${hint.tone}`}>{hint.text}</small>}
            </dd>
          </div>
          <div>
            <dt>المخزن</dt>
            <dd dir="auto">{data.warehouse || '—'}</dd>
          </div>
          <div>
            <dt>آخر تحديث</dt>
            <dd>{formatInventoryStamp(data.updatedAt)}</dd>
          </div>
          {staff && data.sku && (
            <div>
              <dt>كود الصنف (SKU)</dt>
              <dd dir="ltr">{data.sku}</dd>
            </div>
          )}
          {staff && data.qcRef && (
            <div>
              <dt>مرجع الجودة (QC)</dt>
              <dd dir="auto">{data.qcRef}</dd>
            </div>
          )}
        </dl>

        {staff && data.notes && (
          <div className="tr-notes">
            <b>ملاحظات التشغيلة</b>
            <p dir="auto">{data.notes}</p>
          </div>
        )}

        {staff ? (
          <>
            <div className="tr-actions">
              {canWrite && (
                <button type="button" className="tr-btn tr-btn--primary" onClick={onMovement}>
                  <InvIcon name="plus" />
                  تسجيل حركة
                </button>
              )}
              <button type="button" className="tr-btn" onClick={onLabels}>
                <InvIcon name="label" />
                طباعة الملصق
              </button>
              <button type="button" className="tr-btn tr-btn--ghost" onClick={onInventory}>
                <InvIcon name="layers" />
                فتح في المخزون
              </button>
            </div>

            <div className="tr-timeline-head">
              <h2>سجل الحركات</h2>
              <span>
                {ledger.length} {ledger.length === 1 ? 'حركة' : 'حركات'} · السجل غير قابل للتعديل
              </span>
            </div>

            {ledger.length === 0 ? (
              <p className="tr-empty">لا توجد حركات مسجلة لهذه التشغيلة بعد.</p>
            ) : (
              <ol className="tr-timeline">
                {ledger.map(({ movement, balance }) => {
                  const meta = MOVEMENT_META[movement.kind];
                  const isIn = meta.direction === 'in';
                  return (
                    <li
                      key={movement.id}
                      className={`tr-tl-item ${isIn ? 'is-in' : 'is-out'}`}
                    >
                      <span className="tr-tl-dot" aria-hidden="true" />
                      <div className="tr-tl-card">
                        <div className="tr-tl-row">
                          <b>{meta.ar}</b>
                          <span className={`tr-tl-qty ${isIn ? 'is-in' : 'is-out'}`}>
                            {movementSigned(movement.kind, movement.qty)}{' '}
                            <small dir="auto">{data.unit}</small>
                          </span>
                        </div>
                        <div className="tr-tl-meta">
                          <span>{formatInventoryStamp(movement.moved_at)}</span>
                          {movement.created_by && (
                            <span title={movement.created_by}>
                              {movement.created_by.split('@')[0]}
                            </span>
                          )}
                        </div>
                        {movement.ref_no && (
                          <div className="tr-tl-ref">
                            <span>مرجع</span>
                            <b dir="auto">{movement.ref_no}</b>
                          </div>
                        )}
                        {movement.note && (
                          <p className="tr-tl-note" dir="auto">
                            {movement.note}
                          </p>
                        )}
                        <div className="tr-tl-balance">
                          الرصيد بعدها <b>{formatQty(balance)}</b>{' '}
                          <span dir="auto">{data.unit}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        ) : (
          <div className="tr-locked">
            <span className="tr-locked-ico">
              <InvIcon name="lock" />
            </span>
            <div>
              <b>سجل الحركات الكامل متاح للموظفين</b>
              <p>
                سجّل الدخول بحساب موظف (Viewer أو Editor) ثم امسح الملصق مرة أخرى لعرض السجل
                الكامل وخيارات الطباعة وفتح التشغيلة في المخزون.
              </p>
            </div>
            <a className="tr-btn tr-btn--primary" href={base}>
              دخول الموظفين
            </a>
          </div>
        )}
      </section>
    </article>
  );
};

/**
 * Dedicated public trace page opened by scanning a batch label
 * (`/?trace=<public_code>`). It renders outside the normal app shell,
 * sidebar, Home and login gate. Visitors without a session see only the
 * whitelisted public facts from `get_public_batch_trace`; signed-in staff
 * (viewer/editor) additionally load the RLS-protected full ledger and can
 * record a movement, print the label and open the batch in Inventory.
 */
export const TracePage: React.FC<{ code: string }> = ({ code }) => {
  const { role, session } = useApp();
  const staff = !!session && !!role;
  const canWrite = staff && canEditRole(role);
  const cleanCode = String(code ?? '').trim().toUpperCase();
  const base = appBase();
  const today = dateISO(Date.now());

  const [publicState, setPublicState] = useState<'loading' | 'ready' | 'error' | 'missing'>(
    'loading'
  );
  const [publicData, setPublicData] = useState<PublicTrace | null>(null);
  const [publicError, setPublicError] = useState('');
  const [publicTick, setPublicTick] = useState(0);

  const [full, setFull] = useState<InventorySnapshot | null>(null);
  const [fullLoading, setFullLoading] = useState(false);
  const [fullError, setFullError] = useState('');
  const [fullTick, setFullTick] = useState(0);

  const [dialog, setDialog] = useState<'label' | 'movement' | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // The trace page is a full-bleed standalone page: lift the app's
  // centred body max-width/padding only while this page is mounted.
  useEffect(() => {
    document.body.classList.add('tr-body');
    return () => {
      document.body.classList.remove('tr-body');
    };
  }, []);

  // Public facts: available to everyone, works without any session.
  useEffect(() => {
    let alive = true;
    if (!cleanCode) {
      setPublicState('missing');
      setPublicData(null);
      return;
    }
    setPublicState('loading');
    setPublicError('');
    (async () => {
      try {
        const result = await fetchPublicTrace(cleanCode);
        if (!alive) return;
        if (result.found) {
          setPublicData(result);
          setPublicState('ready');
        } else {
          setPublicData(null);
          setPublicState('missing');
        }
      } catch (error) {
        if (!alive) return;
        const net = (error as { net?: boolean } | null)?.net;
        setPublicError(
          net
            ? 'لا يوجد اتصال بالإنترنت. تحقق من الاتصال وحاول مرة أخرى.'
            : 'تعذر الاتصال بالخادم. حاول مرة أخرى بعد قليل.'
        );
        setPublicState('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [cleanCode, publicTick]);

  // Full RLS-protected ledger for signed-in staff only.
  useEffect(() => {
    if (!staff) {
      setFull(null);
      setFullError('');
      setFullLoading(false);
      return;
    }
    let alive = true;
    setFullLoading(true);
    setFullError('');
    (async () => {
      try {
        const snapshot = await fetchInventory();
        if (!alive) return;
        setFull(snapshot);
      } catch {
        if (!alive) return;
        setFullError('تعذر تحميل السجل الكامل. حاول إعادة المحاولة.');
      } finally {
        if (alive) setFullLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [staff, fullTick]);

  const staffBatch = useMemo(() => {
    if (!full || !cleanCode) return null;
    return (
      full.batches.find((batch) => batch.public_code.toUpperCase() === cleanCode) ?? null
    );
  }, [full, cleanCode]);
  const staffItem = staffBatch && full ? full.items.find((item) => item.id === staffBatch.item_id) : undefined;
  const staffWarehouse =
    staffBatch && full
      ? full.warehouses.find((warehouse) => warehouse.id === staffBatch.warehouse_id)
      : undefined;

  const ledger = useMemo<LedgerEntry[]>(() => {
    if (!full || !staffBatch) return [];
    let running = 0;
    return batchTraceEvents(full.movements, staffBatch.id).map((movement) => {
      const sign = MOVEMENT_META[movement.kind].direction === 'in' ? 1 : -1;
      running += sign * movement.qty;
      return { movement, balance: running };
    });
  }, [full, staffBatch]);

  const staffReady = !!(staff && staffBatch && staffItem && staffWarehouse && full);
  const staffMissing = !!(staff && full && !fullLoading && !staffBatch);
  const readyPublic = publicState === 'ready' && publicData?.found ? publicData : null;

  const staffDisplay: TraceDisplay | null = staffReady && staffBatch && staffItem && staffWarehouse
    ? {
        batchNo: staffBatch.batch_no,
        itemNameAr: staffItem.name_ar,
        itemNameEn: staffItem.name_en,
        unit: staffItem.unit,
        qty: staffBatch.qty_on_hand,
        status: staffBatch.status,
        expiry: staffBatch.expiry_date,
        production: staffBatch.production_date,
        warehouse: staffWarehouse.name_ar,
        updatedAt: staffBatch.updated_at,
        sku: staffItem.sku,
        qcRef: staffBatch.qc_ref,
        notes: staffBatch.notes,
      }
    : null;

  const publicDisplay: TraceDisplay | null = readyPublic
    ? {
        batchNo: readyPublic.batch_no,
        itemNameAr: readyPublic.item_name_ar,
        itemNameEn: readyPublic.item_name_en,
        unit: readyPublic.unit,
        qty: readyPublic.qty_on_hand,
        status: readyPublic.status,
        expiry: readyPublic.expiry_date,
        production: readyPublic.production_date,
        warehouse: readyPublic.warehouse_name,
        updatedAt: readyPublic.updated_at,
        sku: '',
        qcRef: '',
        notes: '',
      }
    : null;

  const shownBatchNo = staffDisplay?.batchNo ?? publicDisplay?.batchNo ?? '';
  const shownItemName = staffDisplay?.itemNameAr ?? publicDisplay?.itemNameAr ?? '';

  useEffect(() => {
    if (!shownBatchNo) return;
    const previous = document.title;
    document.title = `${shownBatchNo} · ${shownItemName} — RO-WATER`;
    return () => {
      document.title = previous;
    };
  }, [shownBatchNo, shownItemName]);

  const retry = () => {
    setPublicTick((tick) => tick + 1);
    if (staff) setFullTick((tick) => tick + 1);
  };

  const handleSaved = (outcome: SavedOutcome) => {
    setDialog(null);
    setNotice({ tone: 'ok', text: outcome.message });
    setFullTick((tick) => tick + 1);
  };

  const openInventory = () => {
    if (!staffBatch) return;
    window.location.assign(batchTraceUrl(staffBatch.id, base));
  };

  return (
    <div className="tr-page" dir="rtl" lang="ar">
      <header className="tr-top">
        <a className="tr-brand" href={base} aria-label="RO-WATER — الصفحة الرئيسية">
          <span className="tr-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3.2c3.1 4.1 5.7 7.1 5.7 10.4a5.7 5.7 0 0 1-11.4 0C6.3 10.3 8.9 7.3 12 3.2Z" />
              <path d="M9.2 13.9a2.9 2.9 0 0 0 2.9 2.9" />
            </svg>
          </span>
          <span className="tr-brand-text">
            <b>RO-WATER</b>
            <small>Panorama Factory Station</small>
          </span>
        </a>
        <div className="tr-top-side">
          <span className="tr-top-badge">
            <i aria-hidden="true" />
            {staff ? 'وضع الموظف' : 'تتبع التشغيلة'}
          </span>
          <button type="button" className="tr-icon-btn" onClick={retry} aria-label="تحديث البيانات">
            <InvIcon name="refresh" />
          </button>
        </div>
      </header>

      <main className="tr-main">
        {notice && (
          <div
            className={`tr-notice tr-notice--${notice.tone}`}
            role={notice.tone === 'error' ? 'alert' : 'status'}
          >
            <InvIcon name={notice.tone === 'ok' ? 'check' : 'alert'} />
            <span>{notice.text}</span>
            <button
              type="button"
              className="tr-notice-close"
              onClick={() => setNotice(null)}
              aria-label="إغلاق الرسالة"
            >
              <InvIcon name="close" />
            </button>
          </div>
        )}

        {staffDisplay ? (
          <TraceCard
            data={staffDisplay}
            today={today}
            staff
            canWrite={canWrite}
            ledger={ledger}
            base={base}
            onMovement={() => setDialog('movement')}
            onLabels={() => setDialog('label')}
            onInventory={openInventory}
          />
        ) : staffMissing ? (
          <section className="tr-card tr-state" role="alert">
            <span className="tr-state-ico">
              <InvIcon name="alert" />
            </span>
            <h1>التشغيلة غير موجودة</h1>
            <p>
              الكود <code className="tr-code" dir="ltr">{cleanCode || '—'}</code> غير مطابق
              لأي تشغيلة في المخزون. تأكد من الكود الموجود على الملصق أو تواصل مع إدارة المصنع.
            </p>
            <div className="tr-state-actions">
              <a className="tr-btn tr-btn--ghost" href={base}>الرئيسية</a>
            </div>
          </section>
        ) : publicState === 'loading' ? (
          <section className="tr-card tr-state" role="status" aria-live="polite">
            <span className="tr-spinner" aria-hidden="true" />
            <h1>جاري تحميل التشغيلة…</h1>
            <p>لحظات ونعرض لك بيانات التشغيلة من نظام المخزون.</p>
          </section>
        ) : publicState === 'error' ? (
          <section className="tr-card tr-state" role="alert">
            <span className="tr-state-ico">
              <InvIcon name="alert" />
            </span>
            <h1>تعذر تحميل بيانات التشغيلة</h1>
            <p>{publicError}</p>
            <div className="tr-state-actions">
              <button type="button" className="tr-btn tr-btn--primary" onClick={retry}>
                <InvIcon name="refresh" />
                إعادة المحاولة
              </button>
              <a className="tr-btn tr-btn--ghost" href={base}>دخول الموظفين</a>
            </div>
          </section>
        ) : publicState === 'missing' ? (
          <section className="tr-card tr-state" role="alert">
            <span className="tr-state-ico">
              <InvIcon name="alert" />
            </span>
            <h1>التشغيلة غير موجودة</h1>
            <p>
              تأكد من الكود الموجود على الملصق، أو تواصل مع إدارة المصنع. الكود:{' '}
              <code className="tr-code" dir="ltr">{cleanCode || '—'}</code>
            </p>
            <div className="tr-state-actions">
              <button type="button" className="tr-btn tr-btn--ghost" onClick={retry}>
                <InvIcon name="refresh" />
                إعادة المحاولة
              </button>
              <a className="tr-btn tr-btn--ghost" href={base}>دخول الموظفين</a>
            </div>
          </section>
        ) : publicDisplay ? (
          <>
            {staff && fullLoading && (
              <div className="tr-banner" role="status">
                <span className="tr-spinner tr-spinner--sm" aria-hidden="true" />
                جاري تحميل السجل الكامل للموظفين…
              </div>
            )}
            {staff && !fullLoading && fullError && (
              <div className="tr-banner tr-banner--warn" role="alert">
                <InvIcon name="alert" />
                <span>{fullError}</span>
                <button type="button" className="tr-btn tr-btn--ghost" onClick={retry}>
                  إعادة المحاولة
                </button>
              </div>
            )}
            <TraceCard
              data={publicDisplay}
              today={today}
              staff={false}
              canWrite={false}
              ledger={[]}
              base={base}
              onMovement={() => {}}
              onLabels={() => {}}
              onInventory={() => {}}
            />
          </>
        ) : (
          <section className="tr-card tr-state" role="status" aria-live="polite">
            <span className="tr-spinner" aria-hidden="true" />
            <h1>جاري تحميل التشغيلة…</h1>
          </section>
        )}
      </main>

      <footer className="tr-foot">
        RO-WATER · PANORAMA FACTORY STATION
        <span>صفحة تتبع التشغيلة — امسح الكود الموجود على الملصق</span>
      </footer>

      {dialog === 'label' && staffBatch && full && (
        <LabelDialog
          batch={staffBatch}
          item={staffItem}
          warehouse={staffWarehouse}
          traceUrl={publicTraceUrl(staffBatch.public_code, base)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'movement' && staffBatch && full && (
        <MovementDialog
          batches={full.batches}
          items={full.items}
          warehouses={full.warehouses}
          initialBatchId={staffBatch.id}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
};
