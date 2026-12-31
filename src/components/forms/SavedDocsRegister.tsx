import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { FormDocRow } from '../../api/formDocs.ts';
import { listAllFormDocs } from '../../api/formDocs.ts';
import { stampLabel } from '../../domain/forms.ts';
import { DEPARTMENTS, FORMS } from '../../domain/formRegistry.ts';
import {
  describeFormRecord,
  matchesFormRecord,
  type FormRecordDetails,
} from '../../domain/formRecords.ts';
import { Icon } from './FormIcons.tsx';

interface SavedDocsRegisterProps {
  /** Controlled rows (workspace). Omit to load every saved document (hub). */
  docs?: FormDocRow[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  /** Restrict the register to one form code (used under the paper). */
  scopeFormCode?: string;
  /** Compact heading spacing when embedded below a form workspace. */
  embedded?: boolean;
}

const MagnifierIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="10.8" cy="10.8" r="6.6" />
    <path d="m16 16 4.2 4.2" />
  </svg>
);

const FunnelIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 5h16l-6.2 7.4V19l-3.6-2v-4.6L4 5Z" />
  </svg>
);

const toggleValue = (list: string[], value: string): string[] =>
  list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

const RecordDetails: React.FC<{ details: FormRecordDetails }> = ({ details }) => (
  <div className="fm-reg-details">
    {details.fields.length > 0 && (
      <section className="fm-reg-detail-sec">
        <h3>بيانات النموذج</h3>
        <dl className="fm-reg-dl">
          {details.fields.map((entry) => (
            <div className="fm-reg-dl-row" key={entry.label}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    )}

    {details.tags.length > 0 && (
      <section className="fm-reg-detail-sec">
        <h3>بطاقات الحالة</h3>
        <div className="fm-reg-tagcards">
          {details.tags.map((tag, index) => (
            <article className="fm-reg-tagcard" key={`${tag.title}-${index}`}>
              <h4>
                {tag.title} <small>{tag.titleEn}</small>
              </h4>
              <dl className="fm-reg-dl">
                {tag.entries.map((entry) => (
                  <div className="fm-reg-dl-row" key={entry.label}>
                    <dt>{entry.label}</dt>
                    <dd>{entry.value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      </section>
    )}

    {details.table && details.table.rows.length > 0 && (
      <section className="fm-reg-detail-sec">
        <h3>
          الجدول <small>{details.table.rows.length} صفوف مكتملة</small>
        </h3>
        <div className="fm-reg-miniwrap" tabIndex={0}>
          <table className="fm-reg-mini">
            <thead>
              <tr>
                {details.table.columns.map((column, index) => (
                  <th key={`${column}-${index}`}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {details.table.rows.map((values, rowIndex) => (
                <tr key={rowIndex}>
                  {values.map((value, cellIndex) => (
                    <td key={cellIndex}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )}

    {details.choices.length > 0 && (
      <section className="fm-reg-detail-sec">
        <h3>الاختيارات</h3>
        <dl className="fm-reg-dl">
          {details.choices.map((entry, index) => (
            <div className="fm-reg-dl-row" key={`${entry.label}-${index}`}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    )}

    {details.notes && (
      <section className="fm-reg-detail-sec">
        <h3>الملاحظات</h3>
        <p className="fm-reg-notes">{details.notes}</p>
      </section>
    )}

    {details.signatures.length > 0 && (
      <section className="fm-reg-detail-sec">
        <h3>التوقيعات</h3>
        <div className="fm-reg-sigs">
          {details.signatures.map((signature, index) => (
            <article className="fm-reg-sig" key={`${signature.role}-${index}`}>
              <h4>{signature.role}</h4>
              <dl className="fm-reg-dl">
                <div className="fm-reg-dl-row">
                  <dt>الاسم</dt>
                  <dd>{signature.name}</dd>
                </div>
                <div className="fm-reg-dl-row">
                  <dt>التوقيع</dt>
                  <dd>{signature.sign}</dd>
                </div>
                <div className="fm-reg-dl-row">
                  <dt>التاريخ</dt>
                  <dd>{signature.date}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      </section>
    )}

    {!details.fields.length &&
      !details.tags.length &&
      !details.table?.rows.length &&
      !details.choices.length &&
      !details.notes &&
      !details.signatures.length && <p className="fm-reg-empty-detail">لا توجد بيانات إضافية في هذا المستند.</p>}
  </div>
);

/**
 * Saved-documents register used in two places:
 *  - Forms & Documents hub: loads every saved form across all departments.
 *  - Inside a form workspace: receives the current form's saved rows, so a
 *    fresh Save appears in the table immediately.
 *
 * Search is submitted with the "بحث" button/Enter and matches every value on
 * the paper (Arabic-normalised). The filter panel supports multi-select form
 * and department filters and an inclusive document-date range.
 */
export const SavedDocsRegister: React.FC<SavedDocsRegisterProps> = ({
  docs,
  loading = false,
  error = '',
  onRetry,
  scopeFormCode,
  embedded = false,
}) => {
  const controlled = docs !== undefined;
  const uid = useId();
  const titleId = `${uid}-title`;
  const searchId = `${uid}-search`;
  const panelId = `${uid}-filters`;

  const [remoteDocs, setRemoteDocs] = useState<FormDocRow[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(!controlled);
  const [remoteError, setRemoteError] = useState('');

  const loadRemote = useCallback(async () => {
    setRemoteLoading(true);
    setRemoteError('');
    try {
      const rows = await listAllFormDocs();
      setRemoteDocs(rows);
    } catch {
      setRemoteError('تعذر تحميل سجل المستندات المحفوظة. تحقق من الاتصال ثم أعد المحاولة.');
    } finally {
      setRemoteLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!controlled) void loadRemote();
  }, [controlled, loadRemote]);

  const allRows = controlled ? (docs ?? []) : remoteDocs;
  const isLoading = controlled ? loading : remoteLoading;
  const loadError = controlled ? error : remoteError;
  const retry = onRetry ?? (() => { void loadRemote(); });

  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedForms, setSelectedForms] = useState<string[]>(() => (scopeFormCode ? [scopeFormCode] : []));
  const [selectedDepts, setSelectedDepts] = useState<string[]>([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const scopedRows = useMemo(() => {
    const rows = scopeFormCode ? allRows.filter((row) => row.form_code === scopeFormCode) : allRows;
    return [...rows].sort((a, b) => {
      const au = a.updated_at || '';
      const bu = b.updated_at || '';
      return au < bu ? 1 : au > bu ? -1 : 0;
    });
  }, [allRows, scopeFormCode]);

  const described = useMemo(
    () => scopedRows.map((row) => ({ row, details: describeFormRecord(row) })),
    [scopedRows]
  );

  const activeFilterCount =
    (scopeFormCode ? 0 : selectedForms.length) +
    selectedDepts.length +
    (fromDate ? 1 : 0) +
    (toDate ? 1 : 0);

  const visible = useMemo(
    () =>
      described.filter(({ row, details }) =>
        matchesFormRecord(row, details, {
          query,
          formCodes: scopeFormCode ? [] : selectedForms,
          departments: selectedDepts,
          fromDate,
          toDate,
        })
      ),
    [described, query, scopeFormCode, selectedForms, selectedDepts, fromDate, toDate]
  );

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(queryDraft.trim());
    setExpandedId(null);
  };

  const resetFilters = () => {
    setSelectedForms(scopeFormCode ? [scopeFormCode] : []);
    setSelectedDepts([]);
    setFromDate('');
    setToDate('');
    setExpandedId(null);
  };

  const resetAll = () => {
    setQueryDraft('');
    setQuery('');
    resetFilters();
  };

  const heading =
    !scopeFormCode && !embedded ? (
      <div className="fm-section-head">
        <div>
          <span className="fm-kicker">أرشيف المستندات</span>
          <h2 id={titleId}>المستندات المحفوظة</h2>
        </div>
        <p>
          كل ما تحفظه من أي نموذج يظهر هنا بكل تفاصيل الورق — ابحث في المحتوى، أو استخدم
          الفلاتر المتعددة للوصول إلى المستند.
        </p>
      </div>
    ) : (
      <div className="fm-reg-head">
        <div>
          <span className="fm-kicker">سجل النموذج</span>
          <h2 id={titleId}>المستندات المحفوظة لهذا النموذج</h2>
        </div>
        <p>بعد الضغط على «حفظ» يظهر المستند هنا فورًا بكل ما كتبته في الورقة.</p>
      </div>
    );

  return (
    <section
      className={`fm-register${embedded ? ' fm-register--embedded' : ''}`}
      aria-labelledby={titleId}
      dir="rtl"
      lang="ar"
    >
      {heading}

      <div className="fm-reg-toolbar">
        <form className="fm-reg-search" role="search" onSubmit={submitSearch}>
          <label className="fm-sr-only" htmlFor={searchId}>
            البحث في محتوى المستندات المحفوظة
          </label>
          <span className="fm-reg-search-ico" aria-hidden="true">
            <MagnifierIcon />
          </span>
          <input
            id={searchId}
            type="search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="ابحث في كل محتوى الورق: رقم، صنف، ملاحظات، توقيع…"
            autoComplete="off"
          />
          <button type="submit" className="fm-reg-searchbtn">
            بحث
          </button>
        </form>

        <div className="fm-reg-tools">
          <button
            type="button"
            className={`fm-reg-filterbtn${activeFilterCount ? ' is-active' : ''}`}
            aria-expanded={filtersOpen}
            aria-controls={panelId}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <FunnelIcon />
            الفلاتر
            {activeFilterCount > 0 && <span className="fm-reg-badge">{activeFilterCount}</span>}
          </button>
          {(query || queryDraft || activeFilterCount > 0) && (
            <button type="button" className="fm-reg-clearbtn" onClick={resetAll}>
              مسح الكل
            </button>
          )}
          <button
            type="button"
            className="fm-reg-refresh"
            onClick={retry}
            disabled={isLoading}
            title="تحديث السجل"
            aria-label="تحديث سجل المستندات"
          >
            <Icon name="refresh" size={16} />
          </button>
        </div>
      </div>

      {filtersOpen && (
        <div className="fm-reg-panel" id={panelId}>
          {!scopeFormCode && (
            <fieldset className="fm-reg-fieldset fm-reg-fieldset--forms">
              <legend>
                النموذج <span>اختيار متعدد</span>
              </legend>
              <div className="fm-reg-checks fm-reg-checks--forms">
                {FORMS.map((form) => (
                  <label className="fm-reg-check" key={form.code}>
                    <input
                      type="checkbox"
                      checked={selectedForms.includes(form.code)}
                      onChange={() => {
                        setSelectedForms((list) => toggleValue(list, form.code));
                        setExpandedId(null);
                      }}
                    />
                    <span>
                      <b>{form.code}</b> {form.ar}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="fm-reg-fieldset">
            <legend>
              الإدارة <span>اختيار متعدد</span>
            </legend>
            <div className="fm-reg-checks">
              {DEPARTMENTS.map((dept) => (
                <label className="fm-reg-check" key={dept.id}>
                  <input
                    type="checkbox"
                    checked={selectedDepts.includes(dept.id)}
                    onChange={() => {
                      setSelectedDepts((list) => toggleValue(list, dept.id));
                      setExpandedId(null);
                    }}
                  />
                  <span>{dept.ar}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="fm-reg-fieldset">
            <legend>تاريخ المستند</legend>
            <div className="fm-reg-dates">
              <label>
                <span>من تاريخ</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(event) => {
                    setFromDate(event.target.value);
                    setExpandedId(null);
                  }}
                />
              </label>
              <label>
                <span>إلى تاريخ</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(event) => {
                    setToDate(event.target.value);
                    setExpandedId(null);
                  }}
                />
              </label>
            </div>
          </fieldset>

          <div className="fm-reg-panel-foot">
            <button type="button" className="fm-reg-clearbtn" onClick={resetFilters}>
              إعادة ضبط الفلاتر
            </button>
            <button type="button" className="fm-reg-filterbtn" onClick={() => setFiltersOpen(false)}>
              تم
            </button>
          </div>
        </div>
      )}

      {!isLoading && !loadError && scopedRows.length > 0 && (
        <div className="fm-reg-summary" role="status" aria-live="polite">
          <span>
            عرض <b>{visible.length}</b> من <b>{scopedRows.length}</b> مستندًا محفوظًا
          </span>
          {query && (
            <button type="button" className="fm-reg-query-chip" onClick={() => { setQuery(''); setQueryDraft(''); setExpandedId(null); }}>
              بحث: «{query}» <span aria-hidden="true">×</span>
              <span className="fm-sr-only">إلغاء البحث</span>
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="fm-reg-state" role="status">
          <Icon name="refresh" size={18} /> جارٍ تحميل سجل المستندات المحفوظة…
        </div>
      ) : loadError ? (
        <div className="fm-reg-state fm-reg-state--error" role="alert">
          <Icon name="warn" size={17} />
          <span>{loadError}</span>
          <button type="button" className="fm-link" onClick={retry}>
            إعادة المحاولة
          </button>
        </div>
      ) : scopedRows.length === 0 ? (
        <div className="fm-reg-state">
          <Icon name="doc" size={20} />
          <span>لا توجد مستندات محفوظة بعد. عبّئ نموذجًا واضغط «حفظ» ليظهر هنا.</span>
        </div>
      ) : visible.length === 0 ? (
        <div className="fm-reg-state">
          <Icon name="info" size={18} />
          <span>لا توجد نتائج مطابقة. جرّب كلمة بحث أو فلاتر أقل.</span>
        </div>
      ) : (
        <div className="fm-reg-table-wrap" tabIndex={0}>
          <table className="fm-reg-table">
            <caption className="fm-sr-only">سجل المستندات المحفوظة</caption>
            <thead>
              <tr>
                <th>النموذج</th>
                <th>رقم المستند</th>
                <th>التاريخ</th>
                <th>الإدارة</th>
                <th>آخر تعديل</th>
                <th>التفاصيل</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ row, details }) => {
                const open = expandedId === row.id;
                const detailId = `${uid}-detail-${row.id}`;
                return (
                  <React.Fragment key={row.id}>
                    <tr className={open ? 'is-open' : undefined}>
                      <td>
                        <span className="fm-reg-formcell">
                          <span className={`fm-reg-code fm-dept-${row.department}`}>{row.form_code}</span>
                          <span className="fm-reg-formtitle">{details.formTitle}</span>
                        </span>
                      </td>
                      <td className="fm-reg-docnum" dir="ltr">
                        {row.doc_number || '—'}
                      </td>
                      <td className="fm-reg-date" dir="ltr">
                        {row.doc_date || '—'}
                      </td>
                      <td>{details.departmentLabel}</td>
                      <td>
                        <span className="fm-reg-updated">{row.updated_at ? stampLabel(row.updated_at) : '—'}</span>
                        {row.updated_by && (
                          <span className="fm-reg-by">{row.updated_by.split('@')[0]}</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="fm-reg-toggle"
                          aria-expanded={open}
                          aria-controls={detailId}
                          onClick={() => setExpandedId(open ? null : row.id)}
                        >
                          {open ? 'إخفاء' : 'عرض الكل'}
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="fm-reg-detail-row" id={detailId}>
                        <td colSpan={6}>
                          <RecordDetails details={details} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
