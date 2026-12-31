/**
 * Saved-form register helpers: one saved Supabase row → a complete, printable
 * view of every value on its paper (fields, tables, choices, notes, signatures
 * and F-13 tags), plus Arabic-aware search and multi-filter matching.
 *
 * Pure domain code: no React, no network, no storage. The register component
 * and the unit tests both consume these helpers.
 */
import { computeCell, dateDisplayToISO } from './forms.ts';
import type { DeptId, FormData } from './forms.ts';
import { getDepartment, getForm } from './formRegistry.ts';

export interface FormRecordRow {
  id: string;
  form_code: string;
  department: DeptId;
  title: string;
  doc_number: string | null;
  doc_date: string | null;
  data: FormData;
  rev?: number;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface RecordEntry {
  label: string;
  value: string;
}

export interface RecordTable {
  columns: string[];
  rows: string[][];
}

export interface RecordSignature {
  role: string;
  name: string;
  sign: string;
  date: string;
}

export interface RecordTagDetails {
  title: string;
  titleEn: string;
  entries: RecordEntry[];
}

export interface FormRecordDetails {
  formCode: string;
  formTitle: string;
  formTitleEn: string;
  departmentLabel: string;
  fields: RecordEntry[];
  tags: RecordTagDetails[];
  table: RecordTable | null;
  choices: RecordEntry[];
  notes: string;
  signatures: RecordSignature[];
  /** Every label and value flattened for search. */
  content: string;
}

export interface FormRecordFilters {
  query?: string;
  /** Empty / omitted = all forms. */
  formCodes?: string[];
  /** Empty / omitted = all departments. */
  departments?: string[];
  /** Inclusive YYYY-MM-DD bounds on doc_date. */
  fromDate?: string;
  toDate?: string;
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value : value == null ? '' : String(value);

/** Case/diacritic-insensitive search normalization, including Arabic forms. */
export function normalizeArabicSearch(value: string): string {
  return text(value)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Document date as YYYY-MM-DD, accepting DD/MM/YYYY and ISO timestamps. */
export function formRecordDateISO(value: string | null | undefined): string | null {
  const v = text(value).trim();
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) {
    const iso = dateDisplayToISO(v);
    return iso || null;
  }
  return null;
}

function optionLabel(
  options: Array<{ value: string; label: string }>,
  value: string
): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

/** Build the full detail view and the search corpus for one saved row. */
export function describeFormRecord(row: FormRecordRow): FormRecordDetails {
  const def = getForm(row.form_code);
  const dept = getDepartment(row.department);
  const data = row.data ?? ({} as FormData);
  const parts: string[] = [];
  const add = (...values: Array<string | null | undefined>) => {
    for (const value of values) {
      const v = text(value).trim();
      if (v) parts.push(v);
    }
  };

  add(row.form_code, row.title, def?.ar, def?.en, row.department, dept?.ar, dept?.en);
  add(row.doc_number, row.doc_date, row.updated_by, row.rev != null ? `rev ${row.rev}` : '');
  if (dept) {
    add(dept.tagline, dept.description);
  }

  const fields: RecordEntry[] = [];
  if (def && def.layout !== 'tags') {
    for (const field of def.fields) {
      const value = text(data.fields?.[field.key]);
      fields.push({ label: field.label, value: value || '—' });
      add(field.label, value);
    }
  } else if (!def) {
    for (const [key, raw] of Object.entries(data.fields ?? {})) {
      const value = text(raw);
      fields.push({ label: key, value: value || '—' });
      add(key, value);
    }
  }

  const tags: RecordTagDetails[] = [];
  if (def?.layout === 'tags') {
    const tagDefs = def.tags ?? [];
    const tagValues = Array.isArray(data.tags) ? data.tags : [];
    tagDefs.forEach((tag, index) => {
      const source = tagValues[index] ?? {};
      const entries: RecordEntry[] = def.fields.map((field) => {
        const value = text(source[field.key]);
        add(field.label, value);
        return { label: field.label, value: value || '—' };
      });
      add(tag.ar, tag.en);
      tags.push({ title: tag.ar, titleEn: tag.en, entries });
    });
  }

  let table: RecordTable | null = null;
  if (def?.columns?.length) {
    const colDefs = def.columns;
    const columns = ['م', ...colDefs.map((c) => c.label)];
    const rows: string[][] = [];
    const sourceRows = Array.isArray(data.rows) ? data.rows : [];
    sourceRows.forEach((source, rowIndex) => {
      if (!source) return;
      const values = colDefs.map((col) =>
        col.compute ? computeCell(col, source) : text(source[col.key])
      );
      if (!values.some((v) => text(v).trim() !== '')) return;
      rows.push([String(rowIndex + 1), ...values.map((v) => v || '—')]);
      add(...values);
    });
    table = { columns, rows };
  }

  const choices: RecordEntry[] = [];
  if (def?.choices?.length) {
    for (const group of def.choices) {
      if (group.kind === 'amounts') {
        for (const option of group.options) {
          const value = text(data.choices?.[option.value]);
          const label = `${group.label} — ${option.label}`;
          choices.push({ label, value: value || '—' });
          add(label, value);
        }
      } else if (group.kind === 'multi') {
        const raw = data.choices?.[group.key];
        const selected = Array.isArray(raw) ? raw.map(String) : [];
        const shown = selected.map((value) => optionLabel(group.options, value)).join('، ');
        choices.push({ label: group.label, value: shown || '—' });
        add(group.label, shown);
      } else {
        const raw = text(data.choices?.[group.key]);
        const shown = raw ? optionLabel(group.options, raw) : '';
        choices.push({ label: group.label, value: shown || '—' });
        add(group.label, shown);
      }
    }
  } else if (!def) {
    for (const [key, raw] of Object.entries(data.choices ?? {})) {
      const value = Array.isArray(raw) ? raw.join('، ') : text(raw);
      choices.push({ label: key, value: value || '—' });
      add(key, value);
    }
  }

  const notes = text(data.notes);
  add(notes);

  const signatures: RecordSignature[] = [];
  const sigDefs = def?.signatures ?? [];
  const sigValues = Array.isArray(data.sigs) ? data.sigs : [];
  if (sigDefs.length) {
    sigDefs.forEach((sig, index) => {
      const value = sigValues[index] ?? { name: '', sign: '', date: '' };
      signatures.push({
        role: sig.role,
        name: text(value.name) || '—',
        sign: text(value.sign) || '—',
        date: text(value.date) || '—',
      });
      add(sig.role, value.name, value.sign, value.date);
    });
  } else {
    sigValues.forEach((value) => {
      signatures.push({
        role: 'التوقيع',
        name: text(value.name) || '—',
        sign: text(value.sign) || '—',
        date: text(value.date) || '—',
      });
      add(value.name, value.sign, value.date);
    });
  }

  return {
    formCode: row.form_code,
    formTitle: def?.ar ?? row.title,
    formTitleEn: def?.en ?? '',
    departmentLabel: dept?.ar ?? row.department,
    fields,
    tags,
    table,
    choices,
    notes,
    signatures,
    content: parts.join(' '),
  };
}

/** True when one saved record passes every supplied search/filter criterion. */
export function matchesFormRecord(
  row: FormRecordRow,
  details: FormRecordDetails,
  filters: FormRecordFilters
): boolean {
  if (filters.formCodes?.length && !filters.formCodes.includes(row.form_code)) return false;
  if (filters.departments?.length && !filters.departments.includes(row.department)) return false;

  if (filters.fromDate || filters.toDate) {
    const date = formRecordDateISO(row.doc_date);
    if (!date) return false;
    if (filters.fromDate && date < filters.fromDate) return false;
    if (filters.toDate && date > filters.toDate) return false;
  }

  const tokens = normalizeArabicSearch(filters.query ?? '')
    .split(' ')
    .filter(Boolean);
  if (tokens.length) {
    const haystack = normalizeArabicSearch(details.content);
    if (!tokens.every((token) => haystack.includes(token))) return false;
  }
  return true;
}

/** Filter saved rows by free-text search + multi-select + date range. */
export function filterFormRecords<T extends FormRecordRow>(
  rows: T[],
  filters: FormRecordFilters
): T[] {
  return rows.filter((row) => matchesFormRecord(row, describeFormRecord(row), filters));
}
