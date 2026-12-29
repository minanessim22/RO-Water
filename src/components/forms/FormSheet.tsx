import React, { useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import type {
  ChoiceDef,
  ColumnDef,
  FormData,
  FormDef,
  FormFieldDef,
  SignatureValue,
} from '../../domain/forms.ts';
import {
  NOTES_MAX,
  computeCell,
  dateDisplayToISO,
  dateDisplayValue,
  datetimeDisplayToLocalInput,
  datetimeDisplayValue,
  formatNumber,
  isoToDateDisplay,
  localInputToDatetimeDisplay,
  normalizeTime,
  sumComputedColumn,
} from '../../domain/forms.ts';
import { DropletMark, Icon } from './FormIcons.tsx';

export type SheetMode = 'edit' | 'print';
export type SheetChange = (recipe: (data: FormData) => FormData) => void;

export interface FormSheetProps {
  def: FormDef;
  data: FormData;
  mode: SheetMode;
  readOnly?: boolean;
  onChange?: SheetChange;
}

/* -------------------------------------------------------------------------- */
/*  Small controls                                                            */
/* -------------------------------------------------------------------------- */

interface AutoGrowProps {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  className?: string;
  ariaLabel: string;
  placeholder?: string;
  maxLength?: number;
}

/** Textarea that grows with its content so nothing is hidden when printed. */
const AutoGrow: React.FC<AutoGrowProps> = ({
  value,
  onChange,
  readOnly,
  className,
  ariaLabel,
  placeholder,
  maxLength,
}) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 24)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      className={className}
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      readOnly={readOnly}
      aria-label={ariaLabel}
      placeholder={readOnly ? undefined : placeholder}
      maxLength={maxLength}
      rows={1}
      spellCheck={false}
    />
  );
};

const fieldPlaceholder = (field: FormFieldDef): string => {
  if (field.placeholder) return field.placeholder;
  if (field.type === 'date') return 'اختر التاريخ';
  if (field.type === 'time') return 'اختر الوقت';
  if (field.type === 'datetime') return 'اختر التاريخ والوقت';
  return '';
};

const isLtrField = (field: FormFieldDef): boolean => field.type === 'number';

type PickerKind = 'date' | 'time' | 'datetime';

const isPickerField = (field: FormFieldDef): boolean =>
  field.type === 'date' || field.type === 'time' || field.type === 'datetime';

interface PickerInputProps {
  kind: PickerKind;
  /** Stored/display value: DD/MM/YYYY, HH:MM or DD/MM/YYYY HH:MM. */
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
}

/**
 * Native date / time / datetime-local input under a styled RTL display.
 * Tapping anywhere opens the phone's native picker; typing/keyboard navigation
 * still works because the real input sits transparently on top of the display.
 * Values stay in the same friendly display format that the paper prints.
 */
const PickerInput: React.FC<PickerInputProps> = ({
  kind,
  value,
  onChange,
  readOnly,
  ariaLabel,
  placeholder,
  className,
}) => {
  const nativeValue =
    kind === 'date'
      ? dateDisplayToISO(value)
      : kind === 'time'
        ? normalizeTime(value)
        : datetimeDisplayToLocalInput(value);
  const display =
    kind === 'date'
      ? dateDisplayValue(value)
      : kind === 'time'
        ? normalizeTime(value) || String(value ?? '').trim()
        : datetimeDisplayValue(value);
  const fallback =
    kind === 'time' ? 'اختر الوقت' : kind === 'datetime' ? 'اختر التاريخ والوقت' : 'اختر التاريخ';

  const handleNative = (raw: string) => {
    if (!raw) {
      onChange?.('');
      return;
    }
    if (kind === 'date') {
      const shown = isoToDateDisplay(raw);
      if (shown) onChange?.(shown);
    } else if (kind === 'time') {
      const t = normalizeTime(raw);
      if (t) onChange?.(t);
    } else {
      const shown = localInputToDatetimeDisplay(raw);
      if (shown) onChange?.(shown);
    }
  };

  return (
    <span
      className={`fm-picker fm-picker--${kind}${display ? '' : ' is-empty'}${className ? ` ${className}` : ''}`}
    >
      <span
        className="fm-picker-display"
        aria-hidden={readOnly ? undefined : true}
        title={display || undefined}
      >
        {display || placeholder || fallback}
      </span>
      <span className="fm-picker-icon" aria-hidden="true">
        <Icon name={kind === 'time' ? 'clock' : 'calendar'} size={14} />
      </span>
      <input
        className="fm-picker-native"
        type={kind === 'datetime' ? 'datetime-local' : kind}
        value={nativeValue}
        onChange={(e) => handleNative(e.target.value)}
        disabled={readOnly}
        aria-label={ariaLabel}
        autoComplete="off"
        onClick={(e) => {
          if (readOnly) return;
          const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
          try {
            el.showPicker?.();
          } catch {
            // Older browsers simply focus/open the native control themselves.
          }
        }}
      />
    </span>
  );
};

/* -------------------------------------------------------------------------- */
/*  Letterhead and title                                                      */
/* -------------------------------------------------------------------------- */

const SheetHeader: React.FC<{ def: FormDef }> = ({ def }) => (
  <header className="fm-letterhead">
    <div className="fm-brand">
      <span className="fm-brand-mark" aria-hidden="true">
        <DropletMark size={34} />
      </span>
      <div className="fm-brand-text">
        <strong>شركة بانوراما للمشروبات</strong>
        <span>مصنع المياه · Panorama Beverages Company — Water Factory</span>
      </div>
    </div>
    <div className="fm-letterhead-meta">
      <span className="fm-code-badge">{def.code}</span>
      <span className="fm-letterhead-sys">نظام المخازن المتكامل</span>
    </div>
  </header>
);

const TitleBlock: React.FC<{ def: FormDef }> = ({ def }) => (
  <div className="fm-title-block">
    <h2 className="fm-title-ar">{def.ar}</h2>
    <div className="fm-title-en">{def.en}</div>
  </div>
);

/* -------------------------------------------------------------------------- */
/*  Main editable / printable sheet                                           */
/* -------------------------------------------------------------------------- */

const SIG_LABELS: Array<{ key: keyof SignatureValue; ar: string }> = [
  { key: 'name', ar: 'الاسم' },
  { key: 'sign', ar: 'التوقيع' },
  { key: 'date', ar: 'التاريخ' },
];

export const FormSheet: React.FC<FormSheetProps> = ({
  def,
  data,
  mode,
  readOnly,
  onChange,
}) => {
  const printMode = mode === 'print';
  const ro = printMode || !!readOnly;
  const change: SheetChange = (recipe) => {
    if (ro || !onChange) return;
    onChange(recipe);
  };

  const setField = (key: string, value: string) => {
    change((d) => ({ ...d, fields: { ...d.fields, [key]: value } }));
  };

  const setCell = (rowIndex: number, key: string, value: string) => {
    change((d) => ({
      ...d,
      rows: d.rows.map((row, i) => (i === rowIndex ? { ...row, [key]: value } : row)),
    }));
  };

  const setAmount = (key: string, value: string) => {
    change((d) => ({ ...d, choices: { ...d.choices, [key]: value } }));
  };

  const toggleChoice = (group: ChoiceDef, value: string) => {
    change((d) => {
      const prev = d.choices[group.key];
      if (group.kind === 'multi') {
        const list = Array.isArray(prev) ? prev : [];
        const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
        return { ...d, choices: { ...d.choices, [group.key]: next } };
      }
      const next = prev === value ? '' : value;
      return { ...d, choices: { ...d.choices, [group.key]: next } };
    });
  };

  const setTagField = (tagIndex: number, key: string, value: string) => {
    change((d) => ({
      ...d,
      tags: (d.tags ?? []).map((tag, i) => (i === tagIndex ? { ...tag, [key]: value } : tag)),
    }));
  };

  if (def.layout === 'tags') {
    return (
      <div
        dir="rtl"
        lang="ar"
        data-form-code={def.code}
        className={`fm-sheet fm-sheet--tags${printMode ? ' fm-sheet--print' : ''}${ro ? ' is-readonly' : ''}`}
      >
        <SheetHeader def={def} />
        <div className="fm-tags-heading">
          <h2>{def.ar}</h2>
          <span>
            {def.en} · قص البطاقات واستخدمها على الباليتات
          </span>
        </div>
        <div className="fm-tags">
          {(def.tags ?? []).map((tag, tagIndex) => {
            const tagData = data.tags?.[tagIndex] ?? {};
            return (
              <section
                key={tag.key}
                className={`fm-tag fm-tag--${tag.tone}`}
                aria-label={`بطاقة ${tag.ar}`}
              >
                <div className="fm-tag-band">
                  <div className="fm-tag-titles">
                    <strong>{tag.ar}</strong>
                    <span>{tag.en}</span>
                  </div>
                  <span className="fm-tag-code">{def.code}</span>
                </div>
                <div className="fm-tag-fields">
                  {def.fields.map((field) => {
                    const value = tagData[field.key] ?? '';
                    return (
                      <div className="fm-tag-row" key={field.key}>
                        <span className="fm-tag-label">{field.label}</span>
                        {printMode ? (
                          <span className="fm-print-value fm-tag-value">{value}</span>
                        ) : isPickerField(field) ? (
                          <PickerInput
                            kind={field.type as PickerKind}
                            value={value}
                            onChange={
                              ro ? undefined : (v) => setTagField(tagIndex, field.key, v)
                            }
                            readOnly={ro}
                            ariaLabel={`${tag.ar} — ${field.label}`}
                            placeholder={fieldPlaceholder(field)}
                            className="fm-tag-picker"
                          />
                        ) : field.key === 'reason' ? (
                          <AutoGrow
                            className="fm-input fm-tag-input fm-tag-area"
                            value={value}
                            onChange={
                              ro ? undefined : (v) => setTagField(tagIndex, field.key, v)
                            }
                            readOnly={ro}
                            ariaLabel={`${tag.ar} — ${field.label}`}
                            placeholder={ro ? undefined : '—'}
                            maxLength={300}
                          />
                        ) : (
                          <input
                            className={`fm-input fm-tag-input${isLtrField(field) ? ' is-ltr' : ''}`}
                            value={value}
                            onChange={(e) => setTagField(tagIndex, field.key, e.target.value)}
                            readOnly={ro}
                            aria-label={`${tag.ar} — ${field.label}`}
                            placeholder={ro ? undefined : fieldPlaceholder(field)}
                            inputMode={field.type === 'number' ? 'decimal' : undefined}
                            maxLength={field.type === 'number' ? 80 : 300}
                            autoComplete="off"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        <div className="fm-tags-note">
          بطاقات حالة الجودة — تُطبع على ورق مقاوم للرطوبة، وتُقص على الخطوط المتقطعة.
        </div>
      </div>
    );
  }

  const cols = def.columns ?? [];
  const columnCount = cols.length + 1;
  const serialWidth = Math.max(
    4,
    100 - cols.reduce((sum, c) => sum + (Number.parseFloat(c.width) || 0), 0)
  );
  const rowCount = def.rowCount ?? 0;
  const hasTable = cols.length > 0 && rowCount > 0;

  // Total row for money tables (F-02, F-14): sum of the computed line totals.
  const totalCol = cols.find((c) => c.compute === 'lineTotal' && sumComputedColumn(def, data, c.key) != null);
  const totalSum = totalCol ? sumComputedColumn(def, data, totalCol.key) : null;
  const totalIndex = totalCol ? cols.findIndex((c) => c.key === totalCol.key) : -1;

  const renderCell = (col: ColumnDef, row: Record<string, string>, rowIndex: number) => {
    const aria = `${col.label} — صف ${rowIndex + 1}`;
    if (col.compute) {
      const value = computeCell(col, row);
      if (printMode) return <span className="fm-calc-value">{value}</span>;
      return (
        <span className={`fm-calc${value ? '' : ' is-empty'}`} aria-label={aria}>
          {value || '—'}
        </span>
      );
    }
    const value = row[col.key] ?? '';
    if (printMode) {
      const shown = col.type === 'date' ? dateDisplayValue(value) : value;
      return (
        <span className={`fm-print-cell${col.type === 'select' ? ' is-center' : ''}`}>{shown}</span>
      );
    }
    if (col.type === 'select') {
      return (
        <select
          className="fm-cell-select"
          value={value}
          onChange={(e) => setCell(rowIndex, col.key, e.target.value)}
          disabled={ro}
          aria-label={aria}
        >
          <option value="">—</option>
          {(col.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }
    if (col.type === 'textarea') {
      return (
        <AutoGrow
          className="fm-cell-area"
          value={value}
          onChange={ro ? undefined : (v) => setCell(rowIndex, col.key, v)}
          readOnly={ro}
          ariaLabel={aria}
          placeholder={ro ? undefined : '—'}
          maxLength={800}
        />
      );
    }
    if (col.type === 'date') {
      return (
        <PickerInput
          kind="date"
          value={value}
          onChange={ro ? undefined : (v) => setCell(rowIndex, col.key, v)}
          readOnly={ro}
          ariaLabel={aria}
          placeholder="—"
          className="fm-cell-picker"
        />
      );
    }
    const ltr = col.type === 'number';
    return (
      <input
        className={`fm-cell-input${ltr ? ' is-ltr' : ''}`}
        value={value}
        onChange={(e) => setCell(rowIndex, col.key, e.target.value)}
        readOnly={ro}
        aria-label={aria}
        inputMode={col.type === 'number' ? 'decimal' : undefined}
        maxLength={400}
        autoComplete="off"
      />
    );
  };

  const sigs = def.signatures ?? [];
  const sheetClass = [
    'fm-sheet',
    def.layout === 'pallet' ? 'fm-sheet--pallet' : '',
    printMode ? 'fm-sheet--print' : '',
    ro ? 'is-readonly' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div dir="rtl" lang="ar" data-form-code={def.code} className={sheetClass}>
      <SheetHeader def={def} />
      <TitleBlock def={def} />

      <div className="fm-info">
        {def.fields.map((field) => {
          const value = data.fields[field.key] ?? '';
          return (
            <div
              key={field.key}
              className={`fm-info-item${field.type === 'number' ? ' is-num' : ''}${field.strong ? ' is-strong' : ''}`}
            >
              <span className="fm-info-label">{field.label}</span>
              {printMode ? (
                <span className="fm-print-value fm-info-print">{value}</span>
              ) : isPickerField(field) ? (
                <PickerInput
                  kind={field.type as PickerKind}
                  value={value}
                  onChange={ro ? undefined : (v) => setField(field.key, v)}
                  readOnly={ro}
                  ariaLabel={field.label}
                  placeholder={fieldPlaceholder(field)}
                  className="fm-info-picker"
                />
              ) : (
                <input
                  className={`fm-input${isLtrField(field) ? ' is-ltr' : ''}`}
                  value={value}
                  onChange={(e) => setField(field.key, e.target.value)}
                  readOnly={ro}
                  aria-label={field.label}
                  placeholder={ro ? undefined : fieldPlaceholder(field)}
                  inputMode={field.type === 'number' ? 'decimal' : undefined}
                  maxLength={field.type === 'number' ? 80 : 400}
                  autoComplete="off"
                />
              )}
            </div>
          );
        })}
      </div>

      {(def.choices ?? []).length > 0 && (
        <div className="fm-choices">
          {(def.choices ?? []).map((group) => {
            const val = data.choices[group.key];
            return (
              <div className="fm-choice-row" key={group.key} role="group" aria-label={group.label}>
                <span className="fm-choice-label">{group.label}:</span>
                <div className="fm-choice-body">
                  {group.kind === 'amounts'
                    ? group.options.map((option) => {
                        const value = String(data.choices[option.value] ?? '');
                        return (
                          <div
                            key={option.value}
                            className={`fm-amount fm-tone-${option.tone ?? 'neutral'}`}
                          >
                            <span className="fm-amount-dot" aria-hidden="true" />
                            <span className="fm-option-label">{option.label}:</span>
                            {printMode ? (
                              <span className="fm-print-value fm-amount-print">{value}</span>
                            ) : (
                              <input
                                className="fm-input fm-amount-input is-ltr"
                                value={value}
                                onChange={(e) => setAmount(option.value, e.target.value)}
                                readOnly={ro}
                                aria-label={`${group.label} — ${option.label}`}
                                inputMode="decimal"
                                maxLength={40}
                                autoComplete="off"
                              />
                            )}
                          </div>
                        );
                      })
                    : group.options.map((option) => {
                        const selected =
                          group.kind === 'multi'
                            ? Array.isArray(val) && val.includes(option.value)
                            : val === option.value;
                        const tone = option.tone ?? 'neutral';
                        if (printMode) {
                          return (
                            <span
                              key={option.value}
                              className={`fm-opt fm-opt--print fm-tone-${tone}${selected ? ' is-on' : ''}`}
                            >
                              <span className="fm-opt-mark" aria-hidden="true">
                                {selected ? '✓' : ''}
                              </span>
                              <span>{option.label}</span>
                            </span>
                          );
                        }
                        return (
                          <button
                            key={option.value}
                            type="button"
                            className={`fm-opt fm-tone-${tone}${selected ? ' is-on' : ''}`}
                            aria-pressed={selected}
                            disabled={ro}
                            onClick={() => toggleChoice(group, option.value)}
                          >
                            <span className="fm-opt-mark" aria-hidden="true">
                              {selected ? '✓' : ''}
                            </span>
                            <span>{option.label}</span>
                          </button>
                        );
                      })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasTable && (
        <div className="fm-table-block">
          <div className="fm-table-scroll">
          <table className="fm-table">
            <colgroup>
              <col style={{ width: `${serialWidth}%` }} />
              {cols.map((c) => (
                <col key={c.key} style={{ width: `${c.width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className="fm-th-serial">م</th>
                {cols.map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rowCount }, (_, rowIndex) => {
                const row = data.rows[rowIndex] ?? {};
                return (
                  <tr key={rowIndex}>
                    <td className="fm-serial">{rowIndex + 1}</td>
                    {cols.map((c) => (
                      <td
                        key={c.key}
                        className={`${c.compute ? 'fm-cell-calc' : ''}${c.type === 'select' ? ' fm-cell-has-select' : ''}`}
                      >
                        {renderCell(c, row, rowIndex)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
            {totalCol && totalSum != null && (
              <tfoot>
                <tr>
                  <td colSpan={totalIndex + 1} className="fm-total-label">
                    الإجمالي العام
                  </td>
                  <td className="fm-total-value">{formatNumber(totalSum)}</td>
                  {cols.length - totalIndex - 1 > 0 && (
                    <td colSpan={cols.length - totalIndex - 1} />
                  )}
                </tr>
              </tfoot>
            )}
          </table>
          </div>
          {!printMode && (
            <div className="fm-table-hint" aria-hidden="true">
              اسحب الجدول أفقيًا لعرض كل الأعمدة
            </div>
          )}
          <span className="fm-sr-only">
            جدول يحتوي على {rowCount} صفًا و{columnCount} عمودًا.
          </span>
        </div>
      )}

      {def.notes && (
        <div className="fm-notes">
          <div className="fm-notes-label">ملاحظات</div>
          {printMode ? (
            <div className="fm-notes-print">{data.notes}</div>
          ) : (
            <AutoGrow
              className="fm-notes-input"
              value={data.notes}
              onChange={ro ? undefined : (value) => change((d) => ({ ...d, notes: value }))}
              readOnly={ro}
              ariaLabel="ملاحظات"
              placeholder={ro ? undefined : 'اكتب ملاحظاتك هنا…'}
              maxLength={NOTES_MAX}
            />
          )}
        </div>
      )}

      {sigs.length > 0 && (
        <div
          className="fm-sigs"
          style={{ '--sig-cols': Math.min(4, Math.max(1, sigs.length)) } as CSSProperties}
        >
          {sigs.map((sig, sigIndex) => {
            const value = data.sigs[sigIndex] ?? { name: '', sign: '', date: '' };
            return (
              <div className="fm-sig" key={`${sig.role}-${sigIndex}`}>
                <div className="fm-sig-role">{sig.role}</div>
                {SIG_LABELS.map(({ key, ar }) => (
                  <div className="fm-sig-line" key={key}>
                    <span className="fm-sig-label">{ar}:</span>
                    {printMode ? (
                      <span className={`fm-sig-value${key === 'date' ? ' is-date' : ''}`}>
                        {value[key]}
                      </span>
                    ) : (
                      <input
                        className={`fm-sig-input${key === 'date' ? ' is-date' : ''}`}
                        value={value[key]}
                        onChange={(e) =>
                          change((d) => ({
                            ...d,
                            sigs: d.sigs.map((s, i) =>
                              i === sigIndex ? { ...s, [key]: e.target.value } : s
                            ),
                          }))
                        }
                        readOnly={ro}
                        aria-label={`${sig.role} — ${ar}`}
                        maxLength={key === 'date' ? 40 : 160}
                        autoComplete="off"
                      />
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {def.copies && (
        <div className="fm-copies">
          <span className="fm-copies-label">توزيع النسخ:</span> {def.copies}
        </div>
      )}

      <div className="fm-footline">
        <span>نظام المخازن المتكامل · الدورة المستندية</span>
        <span>
          Panorama Beverages · Water Factory — {def.code}
        </span>
      </div>
    </div>
  );
};
