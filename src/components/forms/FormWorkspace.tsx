import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DeptId, FormData, FormDef } from '../../domain/forms.ts';
import {
  createBlankData,
  docMeta,
  fileBaseName,
  normalizeFormData,
  stampLabel,
} from '../../domain/forms.ts';
import { getDepartment } from '../../domain/formRegistry.ts';
import {
  FormDocConflictError,
  deleteFormDoc,
  listFormDocs,
  saveFormDoc,
} from '../../api/formDocs.ts';
import type { FormDocRow } from '../../api/formDocs.ts';
import { supabase } from '../../api/supabase.ts';
import { clearFormDraft, loadFormDraft, saveFormDraft } from '../../offline/formDrafts.ts';
import { useApp } from '../../store/AppContext.tsx';
import { FormSheet } from './FormSheet.tsx';
import { Icon } from './FormIcons.tsx';
import { SavedDocsRegister } from './SavedDocsRegister.tsx';

interface FormWorkspaceProps {
  def: FormDef;
  /** Department page the user came from (used for the back link). */
  dept: DeptId;
  canWrite: boolean;
  onBack: () => void;
}

interface CurrentDoc {
  id: string | null;
  rev: number | null;
  updatedAt: string | null;
  updatedBy: string | null;
  data: FormData;
  dirty: boolean;
  /** Opened from a local draft that is not on the server yet. */
  restored: boolean;
}

function freshDoc(def: FormDef): CurrentDoc {
  return {
    id: null,
    rev: null,
    updatedAt: null,
    updatedBy: null,
    data: createBlankData(def),
    dirty: false,
    restored: false,
  };
}

function docFromRow(def: FormDef, row: FormDocRow, dirty = false, restored = false): CurrentDoc {
  return {
    id: row.id,
    rev: typeof row.rev === 'number' ? row.rev : null,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
    data: normalizeFormData(def, row.data),
    dirty,
    restored,
  };
}

function docOptionLabel(row: FormDocRow): string {
  const ref = row.doc_number || 'بدون رقم';
  const date = row.doc_date ? ` · ${row.doc_date}` : '';
  const updated = row.updated_at ? ` · آخر تعديل ${stampLabel(row.updated_at)}` : '';
  const who = row.updated_by ? ` · ${row.updated_by.split('@')[0]}` : '';
  return `${ref}${date}${updated}${who}`;
}

/**
 * One form workspace: saved-document picker, editing paper, save/delete with
 * optimistic concurrency, local draft restore, print / Save-as-PDF.
 */
export const FormWorkspace: React.FC<FormWorkspaceProps> = ({ def, dept, canWrite, onBack }) => {
  const { openConfirmModal } = useApp();

  const [docs, setDocs] = useState<FormDocRow[]>([]);
  const [current, setCurrent] = useState<CurrentDoc>(() => freshDoc(def));
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docsError, setDocsError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [notice, setNotice] = useState('');

  // Latest values for async handlers, window listeners and unmount cleanup.
  const currentRef = useRef(current);
  currentRef.current = current;
  const savingRef = useRef(saving);
  savingRef.current = saving;
  const canWriteRef = useRef(canWrite);
  canWriteRef.current = canWrite;
  const defRef = useRef(def);
  defRef.current = def;
  /** Set when the user explicitly discards local changes (confirm dialog). */
  const discardDraftRef = useRef(false);

  /* ---- initial load: saved documents + local draft (or latest for viewers) ---- */
  useEffect(() => {
    let alive = true;
    (async () => {
      setLoadingDocs(true);
      setDocsError('');
      try {
        const rows = await listFormDocs(def.code);
        if (!alive) return;
        setDocs(rows);
        const draft = loadFormDraft(def.code);
        if (draft) {
          const normalized = normalizeFormData(def, draft.data);
          if (draft.id) {
            const row = rows.find((r) => r.id === draft.id);
            if (row) {
              setCurrent({ ...docFromRow(def, row, true, true), data: normalized });
            } else {
              clearFormDraft(def.code);
              setCurrent(freshDoc(def));
            }
          } else {
            setCurrent({
              id: null,
              rev: null,
              updatedAt: null,
              updatedBy: null,
              data: normalized,
              dirty: true,
              restored: true,
            });
          }
        } else if (!canWrite && rows.length > 0) {
          // Viewers cannot create a blank document, so open the latest one.
          setCurrent(docFromRow(def, rows[0]));
        } else {
          setCurrent(freshDoc(def));
        }
      } catch {
        if (!alive) return;
        setDocsError('تعذر تحميل المستندات المحفوظة. تحقق من الاتصال.');
        const draft = loadFormDraft(def.code);
        if (draft) {
          setCurrent({
            id: draft.id,
            rev: typeof draft.rev === 'number' ? draft.rev : null,
            updatedAt: null,
            updatedBy: null,
            data: normalizeFormData(def, draft.data),
            dirty: true,
            restored: true,
          });
        } else {
          setCurrent(freshDoc(def));
        }
      } finally {
        if (alive) setLoadingDocs(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [def, canWrite]);

  /* ---- mark the page as form-printing so @media print hides the shell ---- */
  useEffect(() => {
    document.body.classList.add('has-fm-print');
    return () => {
      document.body.classList.remove('has-fm-print');
    };
  }, []);

  /* ---- local draft autosave (debounced) ---- */
  useEffect(() => {
    if (loadingDocs) return;
    if (!current.dirty) {
      clearFormDraft(def.code);
      return;
    }
    const snapshot = { id: current.id, rev: current.rev, data: current.data, at: Date.now() };
    const timer = window.setTimeout(() => {
      if (!discardDraftRef.current) saveFormDraft(def.code, snapshot);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [def.code, loadingDocs, current.id, current.rev, current.dirty, current.data]);

  /* ---- flush draft when the workspace unmounts (e.g. sidebar navigation) ---- */
  useEffect(() => {
    return () => {
      const c = currentRef.current;
      // Keep the in-memory draft across app-screen switches, but never after
      // sign-out (the session is already cleared before this cleanup runs).
      if (c.dirty && !discardDraftRef.current && supabase.getSession()) {
        saveFormDraft(defRef.current.code, {
          id: c.id,
          rev: c.rev,
          data: c.data,
          at: Date.now(),
        });
      }
    };
  }, []);

  /* ---- warn / flush on a real page unload (refresh, tab close) ---- */
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const c = currentRef.current;
      if (!c.dirty) return;
      if (!discardDraftRef.current) {
        saveFormDraft(defRef.current.code, {
          id: c.id,
          rev: c.rev,
          data: c.data,
          at: Date.now(),
        });
      }
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const handleChange = useCallback((recipe: (data: FormData) => FormData) => {
    discardDraftRef.current = false;
    setCurrent((c) => ({ ...c, data: recipe(c.data), dirty: true, restored: false }));
    setNotice('');
    setSaveError('');
    setConflict(false);
  }, []);

  const refreshDocs = useCallback(async (): Promise<FormDocRow[] | null> => {
    try {
      const rows = await listFormDocs(def.code);
      setDocs(rows);
      setDocsError('');
      return rows;
    } catch {
      setDocsError('تعذر تحميل المستندات المحفوظة. تحقق من الاتصال ثم أعد المحاولة.');
      return null;
    }
  }, [def.code]);

  /* ---- save (new / existing / conflict resolution copy) ---- */
  const doSave = useCallback(
    async (asCopy: boolean) => {
      if (!canWriteRef.current || savingRef.current) return;
      const cur = currentRef.current;
      if (!asCopy && !cur.dirty) return;
      savingRef.current = true;
      setSaving(true);
      setSaveError('');
      setConflict(false);
      setNotice('');
      // Persist the complete canonical form shape (fields, rows, choices,
      // notes, signatures and F-13 tags) so nothing filled on the paper can be
      // dropped by a partial payload. `rawData` keeps the local dirty-check
      // identity; the server row is re-normalized when it returns.
      const rawData = cur.data;
      const sentData = normalizeFormData(def, rawData);
      try {
        const meta = docMeta(def, sentData);
        const row = await saveFormDoc({
          id: asCopy ? undefined : cur.id ?? undefined,
          rev: asCopy ? undefined : cur.rev ?? undefined,
          form_code: def.code,
          department: def.owner,
          title: def.ar,
          doc_number: meta.docNumber,
          doc_date: meta.docDate,
          data: sentData,
        });
        const normalized = normalizeFormData(def, row.data);
        const unchanged = currentRef.current.data === rawData;
        setDocs((prev) => {
          const rest = prev.filter((r) => r.id !== row.id);
          return [row, ...rest]
            .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0))
            .slice(0, 200);
        });
        setDocsError('');
        setCurrent((c) => ({
          id: row.id,
          rev: typeof row.rev === 'number' ? row.rev : null,
          updatedAt: row.updated_at,
          updatedBy: row.updated_by,
          data: unchanged ? normalized : c.data,
          dirty: unchanged ? false : true,
          restored: false,
        }));
        if (unchanged) {
          discardDraftRef.current = false;
          clearFormDraft(def.code);
          setNotice(asCopy ? 'تم حفظ نسختك كمستند جديد' : 'تم حفظ المستند');
        } else {
          setNotice('تم حفظ النسخة المرسلة؛ لا تزال هناك تغييرات أحدث غير محفوظة.');
        }
      } catch (e: unknown) {
        if (e instanceof FormDocConflictError) {
          setConflict(true);
          setSaveError('تم تعديل هذا المستند من مستخدم آخر بعد فتحه. احفظ تغييراتك كنسخة جديدة أو حمّل أحدث نسخة.');
        } else {
          const err = e as { net?: boolean; status?: number } | null;
          if (err && err.net) {
            setSaveError('لا يوجد اتصال بالإنترنت. لم يتم الحفظ — أعد المحاولة قبل مغادرة الصفحة أو تحديثها.');
          } else if (err && (err.status === 401 || err.status === 403)) {
            setSaveError('ليس لديك صلاحية للحفظ أو انتهت الجلسة. سجّل الدخول بحساب محرر.');
          } else {
            setSaveError('تعذر حفظ المستند. حاول مرة أخرى.');
          }
        }
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [def]
  );

  /* ---- conflict: reload the latest server copy (replaces local edits) ---- */
  const reloadLatest = useCallback(async () => {
    const rows = await refreshDocs();
    if (!rows) {
      setSaveError('تعذر تحميل المستندات. تحقق من الاتصال.');
      return;
    }
    discardDraftRef.current = true;
    clearFormDraft(def.code);
    const id = currentRef.current.id;
    const row = id ? rows.find((r) => r.id === id) : undefined;
    if (row) {
      setCurrent(docFromRow(def, row));
      setNotice('تم تحميل أحدث نسخة من المستند');
    } else {
      setCurrent(freshDoc(def));
      setNotice('المستند لم يعد موجودًا؛ تم فتح نموذج جديد');
    }
    setConflict(false);
    setSaveError('');
  }, [def, refreshDocs]);

  const handleReloadLatest = () => {
    openConfirmModal({
      title: 'تحميل أحدث نسخة',
      body: 'سيتم استبدال تغييراتك المحلية بالنسخة المحفوظة على الخادم. هل تريد المتابعة؟',
      onConfirm: () => {
        void reloadLatest();
      },
    });
  };

  /* ---- switching documents / starting a new one / going back ---- */
  const dropDraftAndRun = (action: () => void) => {
    discardDraftRef.current = true;
    clearFormDraft(def.code);
    action();
  };

  const requestTransition = (action: () => void) => {
    if (savingRef.current) return;
    if (!currentRef.current.dirty) {
      action();
      return;
    }
    openConfirmModal({
      title: 'تغييرات غير محفوظة',
      body: 'لديك تغييرات لم تُحفظ في المستند الحالي. هل تريد تجاهلها والمتابعة؟',
      onConfirm: () => dropDraftAndRun(action),
    });
  };

  const applyRow = (row: FormDocRow) => {
    clearFormDraft(def.code);
    discardDraftRef.current = false;
    setCurrent(docFromRow(def, row));
    setSaveError('');
    setConflict(false);
    setNotice('');
  };

  const startNew = () => {
    clearFormDraft(def.code);
    discardDraftRef.current = false;
    setCurrent(freshDoc(def));
    setSaveError('');
    setConflict(false);
    setNotice('');
  };

  const handleNew = () => {
    if (savingRef.current) return;
    const cur = currentRef.current;
    if (!cur.id && !cur.dirty) return;
    requestTransition(startNew);
  };

  const handlePickDoc = (value: string) => {
    if (savingRef.current) return;
    const cur = currentRef.current;
    if (value === '__new__') {
      if (!cur.id && !cur.dirty) return;
      requestTransition(startNew);
      return;
    }
    if (value === cur.id) return;
    const row = docs.find((r) => r.id === value);
    if (!row) return;
    requestTransition(() => applyRow(row));
  };

  const handleBack = () => requestTransition(onBack);

  /* ---- delete ---- */
  const doDelete = useCallback(
    async (id: string) => {
      savingRef.current = true;
      setSaving(true);
      setSaveError('');
      setConflict(false);
      setNotice('');
      try {
        await deleteFormDoc(id);
        setDocs((prev) => prev.filter((r) => r.id !== id));
        clearFormDraft(def.code);
        discardDraftRef.current = false;
        setCurrent(freshDoc(def));
        setDocsError('');
        setNotice('تم حذف المستند');
      } catch (e: unknown) {
        const err = e as { net?: boolean; status?: number } | null;
        if (err && err.net) {
          setSaveError('لا يوجد اتصال بالإنترنت. لم يتم الحذف — حاول مرة أخرى.');
        } else if (err && (err.status === 401 || err.status === 403)) {
          setSaveError('ليس لديك صلاحية الحذف.');
        } else {
          setSaveError('تعذر حذف المستند. حاول مرة أخرى.');
        }
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [def]
  );

  const handleDelete = () => {
    if (!canWriteRef.current || savingRef.current) return;
    const cur = currentRef.current;
    if (!cur.id) return;
    const label = (def.docNumberKey ? cur.data.fields[def.docNumberKey] : '') || 'بدون رقم';
    openConfirmModal({
      title: 'حذف المستند',
      body: `سيتم حذف المستند (${label}) نهائيًا. لا يمكن التراجع عن هذا الإجراء.`,
      kindClass: 'stop',
      onConfirm: () => {
        void doDelete(cur.id as string);
      },
    });
  };

  /* ---- Ctrl/Cmd+S quick save ---- */
  const saveActionRef = useRef<() => void>(() => {});
  saveActionRef.current = () => {
    if (canWriteRef.current && !savingRef.current) void doSave(false);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveActionRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* ---- print / export PDF: set a friendly filename, then open the print dialog ---- */
  const handlePrint = useCallback(() => {
    const cur = currentRef.current;
    const prevTitle = document.title;
    document.title = fileBaseName(def, cur.data);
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
    }
    // Some browsers never fire afterprint when the dialog is dismissed early.
    window.setTimeout(restore, 60000);
  }, [def]);

  const deptInfo = getDepartment(dept);
  const selectedValue = current.id ?? '__new__';
  const currentMissingFromDocs = !!current.id && !docs.some((r) => r.id === current.id);
  const label = def.docNumberKey ? current.data.fields[def.docNumberKey] : '';

  return (
    <div className="fm-workspace" dir="rtl" lang="ar">
      <div className="fm-crumbs">
        <button type="button" className="fm-back" onClick={handleBack} disabled={saving}>
          <Icon name="arrow-right" size={16} /> رجوع
        </button>
        <nav className="fm-breadcrumb" aria-label="مسار التنقل">
          <span>Forms &amp; Documents</span>
          <Icon name="chevron-left" size={13} />
          <span>{deptInfo?.ar ?? ''}</span>
          <Icon name="chevron-left" size={13} />
          <b>
            {def.code} · {def.ar}
          </b>
        </nav>
      </div>

      <section className="fm-toolbar" aria-label="أدوات المستند">
        <div className="fm-toolbar-head">
          <div className="fm-toolbar-title">
            <span className={`fm-formcode fm-dept-${def.owner}`}>{def.code}</span>
            <div className="fm-toolbar-names">
              <h1>{def.ar}</h1>
              <p>{def.en}</p>
            </div>
          </div>
          <div className="fm-actions">
            {canWrite && (
              <>
                <button
                  type="button"
                  className="fm-btn"
                  id="fmNewBtn"
                  onClick={handleNew}
                  disabled={saving || loadingDocs}
                >
                  <Icon name="plus" size={16} /> جديد
                </button>
                <button
                  type="button"
                  className="fm-btn fm-btn--primary"
                  id="fmSaveBtn"
                  onClick={() => void doSave(false)}
                  disabled={saving || loadingDocs || !current.dirty}
                >
                  <Icon name="save" size={16} /> {saving ? 'جارٍ الحفظ…' : 'حفظ'}
                </button>
                {current.id && (
                  <button
                    type="button"
                    className="fm-btn fm-btn--ghost-danger"
                    id="fmDeleteBtn"
                    onClick={handleDelete}
                    disabled={saving || loadingDocs}
                    title="حذف المستند"
                  >
                    <Icon name="trash" size={16} /> حذف
                  </button>
                )}
                <span className="fm-actions-sep" aria-hidden="true" />
              </>
            )}
            <button
              type="button"
              className="fm-btn"
              id="fmPrintBtn"
              onClick={handlePrint}
              disabled={loadingDocs}
            >
              <Icon name="printer" size={16} /> طباعة
            </button>
            <button
              type="button"
              className="fm-btn fm-btn--pdf"
              id="fmPdfBtn"
              onClick={handlePrint}
              disabled={loadingDocs}
              title="حفظ كملف PDF عبر نافذة الطباعة"
            >
              <Icon name="download" size={16} /> PDF
            </button>
          </div>
        </div>

        <div className="fm-docsbar">
          {loadingDocs ? (
            <div className="fm-docs-loading">جارٍ تحميل المستندات المحفوظة…</div>
          ) : docsError ? (
            <div className="fm-docs-error" role="status">
              <Icon name="warn" size={15} />
              <span>{docsError}</span>
              <button
                type="button"
                className="fm-link"
                onClick={() => {
                  void refreshDocs();
                }}
              >
                إعادة المحاولة
              </button>
            </div>
          ) : canWrite || docs.length > 0 ? (
            <label className="fm-docs-pick">
              <span className="fm-docs-pick-label">
                المستندات المحفوظة{docs.length > 0 ? ` (${docs.length})` : ''}
              </span>
              <select
                value={selectedValue}
                onChange={(e) => handlePickDoc(e.target.value)}
                disabled={saving}
                aria-label="اختر مستندًا محفوظًا"
              >
                {canWrite && <option value="__new__">مستند جديد (غير محفوظ)</option>}
                {currentMissingFromDocs && (
                  <option value={current.id ?? ''}>
                    المستند الحالي — {current.rev == null ? 'مسودة غير محفوظة' : 'قيد التعديل'}
                  </option>
                )}
                {docs.map((row) => (
                  <option key={row.id} value={row.id}>
                    {docOptionLabel(row)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="fm-docs-empty">لا توجد مستندات محفوظة لهذا النموذج بعد.</div>
          )}

          <div className="fm-status" aria-live="polite">
            {loadingDocs ? null : saveError ? (
              <span className="fm-status-err" role="alert">
                <Icon name="warn" size={15} />
                <span>{saveError}</span>
                {conflict && (
                  <span className="fm-conflict-actions">
                    <button
                      type="button"
                      className="fm-link"
                      onClick={() => void doSave(true)}
                      disabled={saving}
                    >
                      حفظ كنسخة جديدة
                    </button>
                    <button
                      type="button"
                      className="fm-link"
                      onClick={handleReloadLatest}
                      disabled={saving}
                    >
                      تحميل الأحدث
                    </button>
                  </span>
                )}
              </span>
            ) : saving ? (
              <span className="fm-status-saving">
                <Icon name="refresh" size={15} /> جارٍ الحفظ…
              </span>
            ) : current.dirty ? (
              <span className="fm-status-dirty">
                <span className="fm-dot" aria-hidden="true" /> تغييرات غير محفوظة — مسودة مؤقتة
                بالجلسة، احفظ قبل تحديث الصفحة
              </span>
            ) : notice ? (
              <span className="fm-status-ok">
                <Icon name="check" size={15} /> {notice}
              </span>
            ) : current.id && current.updatedAt ? (
              <span className="fm-status-meta">
                آخر تعديل: {stampLabel(current.updatedAt)}
                {current.updatedBy ? ` · ${current.updatedBy}` : ''}
              </span>
            ) : (
              <span className="fm-status-meta">
                {canWrite
                  ? 'مستند جديد — املأ البيانات ثم اضغط حفظ.'
                  : 'وضع العرض فقط — اختر مستندًا محفوظًا.'}
              </span>
            )}
          </div>
        </div>

        {!canWrite && (
          <div className="fm-readonly">
            <Icon name="lock" size={15} />
            <span>
              وضع العرض فقط: يمكنك فتح المستندات المحفوظة والطباعة وتصدير PDF. الحفظ والتعديل متاح
              للمحررين.
            </span>
          </div>
        )}

        <div className="fm-hints">
          <span>
            <Icon name="info" size={14} /> PDF: اضغط «PDF» ثم اختر «Save as PDF / حفظ بتنسيق PDF» في
            نافذة الطباعة.
          </span>
          {canWrite && (
            <span className="fm-kbd">
              <kbd>Ctrl</kbd> + <kbd>S</kbd> للحفظ السريع
            </span>
          )}
        </div>
      </section>

      {loadingDocs ? (
        <div className="fm-loading" role="status">
          <Icon name="refresh" size={18} /> جارٍ تحميل النموذج…
        </div>
      ) : (
        <>
          {current.restored && (
            <div className="fm-restored" role="status">
              <Icon name="refresh" size={15} /> تم استرجاع مسودة غير محفوظة من الجلسة. راجع
              البيانات ثم اضغط حفظ.
            </div>
          )}
          <div className="fm-paper-scroll">
            <FormSheet
              def={def}
              data={current.data}
              mode="edit"
              readOnly={!canWrite}
              onChange={handleChange}
            />
          </div>
          {/* Dedicated print-only copy: the app shell is hidden in @media print and
              this sheet is hidden on screen, so printing never depends on what is
              around the paper in the current layout. */}
          {typeof document !== 'undefined' &&
            createPortal(
              <div className="fm-print-root" aria-hidden="true">
                <FormSheet def={def} data={current.data} mode="print" />
              </div>,
              document.body
            )}
        </>
      )}

      <SavedDocsRegister
        docs={docs}
        loading={loadingDocs}
        error={docsError}
        onRetry={() => {
          void refreshDocs();
        }}
        scopeFormCode={def.code}
        embedded
      />

      {!loadingDocs && canWrite && label && (
        <span className="fm-sr-only">رقم المستند الحالي: {label}</span>
      )}
    </div>
  );
};
