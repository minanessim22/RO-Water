/**
 * Department forms — pure types and helpers shared by the registry, the UI and
 * the tests. No React, DOM or network access lives here.
 *
 * Every editable document is stored as one JSON object (`FormData`) inside the
 * `form_documents.data` jsonb column. The registry (formRegistry.ts) describes
 * the Arabic paper layout; this module turns that description into a blank
 * document, normalises anything read back from the server or a local draft,
 * evaluates the derived cells and builds export metadata.
 */
import { dateISO, parts } from './tz.ts';

export type DeptId =
  | 'quality'
  | 'warehouse'
  | 'purchasing'
  | 'production'
  | 'sales'
  | 'finance';

export type FormIconName =
  | 'shield'
  | 'warehouse'
  | 'cart'
  | 'factory'
  | 'truck'
  | 'scale'
  | 'doc'
  | 'check'
  | 'tag'
  | 'clipboard'
  | 'search'
  | 'return';

export interface DepartmentDef {
  id: DeptId;
  ar: string;
  en: string;
  tagline: string;
  description: string;
  icon: FormIconName;
}

export type Tone = 'info' | 'ok' | 'warn' | 'bad' | 'neutral';
export type FieldType = 'text' | 'date' | 'time' | 'datetime' | 'number';

export interface FormFieldDef {
  key: string;
  label: string;
  type?: FieldType;
  /** Prefill today's date (Cairo time, DD/MM/YYYY) for a brand-new document. */
  prefillToday?: boolean;
  /** Prefill the current Cairo-local time (HH:MM) for a brand-new document. */
  prefillNow?: boolean;
  placeholder?: string;
  /** Rendered larger — used by the pallet card. */
  strong?: boolean;
}

export interface ChoiceOption {
  value: string;
  label: string;
  tone?: Tone;
}

export interface ChoiceDef {
  key: string;
  label: string;
  /** single = one option, multi = checklist, amounts = labelled numeric inputs. */
  kind: 'single' | 'multi' | 'amounts';
  options: ChoiceOption[];
  defaults?: string[];
}

export type ColumnType = 'text' | 'number' | 'date' | 'select' | 'textarea';
export type ComputedKind = 'lineTotal' | 'difference';

export interface ColumnDef {
  key: string;
  label: string;
  /** Percentage of the table width (serial column included = 100%). */
  width: string;
  type?: ColumnType;
  options?: string[];
  compute?: ComputedKind;
  /** Inputs for a computed cell. lineTotal: [qty, price]; difference: [left, right]. */
  from?: [string, string];
}

export interface SignatureDef {
  role: string;
  /** Department this signatory belongs to; external signers leave it unset. */
  dept?: DeptId;
}

export interface TagDef {
  key: string;
  ar: string;
  en: string;
  tone: Tone;
}

export interface FormDef {
  code: string;
  ar: string;
  en: string;
  owner: DeptId;
  summary: string;
  icon: FormIconName;
  layout?: 'standard' | 'pallet' | 'tags';
  /** Per-tag fields for F-13; header fields for every other form. */
  fields: FormFieldDef[];
  columns?: ColumnDef[];
  rowCount?: number;
  choices?: ChoiceDef[];
  notes?: boolean;
  signatures?: SignatureDef[];
  copies?: string;
  docNumberKey?: string;
  docDateKey?: string;
  tags?: TagDef[];
}

export interface SignatureValue {
  name: string;
  sign: string;
  date: string;
}

export interface FormData {
  fields: Record<string, string>;
  rows: Array<Record<string, string>>;
  choices: Record<string, string | string[]>;
  notes: string;
  sigs: SignatureValue[];
  tags?: Array<Record<string, string>>;
}

export const NOTES_MAX = 6000;
const FIELD_MAX = 400;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown, max = FIELD_MAX): string {
  if (typeof value === 'string') return value.slice(0, max);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value).slice(0, max);
  return '';
}

/** DD/MM/YYYY for a timestamp, in the factory timezone (Africa/Cairo). */
export function todayDMY(now: number = Date.now()): string {
  const iso = dateISO(now);
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function isValidYMD(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Current factory-local 24-hour time as HH:MM. */
export function nowHHMM(now: number = Date.now()): string {
  const p = parts(now, { hour: '2-digit', minute: '2-digit' });
  return `${p.hour}:${p.minute}`;
}

/** Normalise a typed time ("9:05", "09:05:30", "2:30 PM", "٢:٣٠ م") to HH:MM, or ''. */
export function normalizeTime(value: string): string {
  const s = toLatinDigits(String(value ?? '').trim());
  if (!s) return '';
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|a\.m\.?|p\.m\.?|ص|م)?$/i);
  if (!m) return '';
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  let suffix = (m[3] || '').toLowerCase().replace(/\./g, '');
  if (suffix === 'ص') suffix = 'am';
  if (suffix === 'م') suffix = 'pm';
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute > 59) return '';
  if (suffix === 'am' || suffix === 'pm') {
    if (hour < 1 || hour > 12) return '';
    if (hour === 12) hour = 0;
    if (suffix === 'pm') hour += 12;
  }
  if (hour > 23) return '';
  return `${pad2(hour)}:${pad2(minute)}`;
}

/**
 * Parse a displayed/legacy date (DD/MM/YYYY, D-M-YYYY, YYYY-MM-DD, with Arabic
 * digits allowed) into ISO YYYY-MM-DD; '' when it is not a real calendar date.
 */
export function dateDisplayToISO(value: string): string {
  const s = toLatinDigits(String(value ?? '').trim());
  if (!s) return '';
  let year = 0;
  let month = 0;
  let day = 0;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    year = Number(m[1]);
    month = Number(m[2]);
    day = Number(m[3]);
  } else {
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (!m) return '';
    day = Number(m[1]);
    month = Number(m[2]);
    year = Number(m[3]);
  }
  return isValidYMD(year, month, day) ? `${year}-${pad2(month)}-${pad2(day)}` : '';
}

/** ISO YYYY-MM-DD to the displayed DD/MM/YYYY; '' for anything else. */
export function isoToDateDisplay(iso: string): string {
  const m = String(iso ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Canonical displayed date (DD/MM/YYYY) for valid legacy/ISO dates, else the trimmed raw text. */
export function dateDisplayValue(value: string): string {
  const iso = dateDisplayToISO(value);
  return iso ? isoToDateDisplay(iso) : String(value ?? '').trim();
}

/** datetime-local value (YYYY-MM-DDTHH:MM) to the displayed DD/MM/YYYY HH:MM. */
export function localInputToDatetimeDisplay(local: string): string {
  const m = String(local ?? '').trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return '';
  const iso = dateDisplayToISO(`${m[1]}-${m[2]}-${m[3]}`);
  const time = normalizeTime(`${m[4]}:${m[5]}`);
  return iso && time ? `${isoToDateDisplay(iso)} ${time}` : '';
}

/** Displayed DD/MM/YYYY HH:MM (or legacy text) to a datetime-local input value. */
export function datetimeDisplayToLocalInput(value: string): string {
  const s = toLatinDigits(String(value ?? '').trim());
  if (!s) return '';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{1,2}):(\d{2})/);
  if (iso) {
    const date = dateDisplayToISO(`${iso[1]}-${iso[2]}-${iso[3]}`);
    const time = normalizeTime(`${iso[4]}:${iso[5]}`);
    return date && time ? `${date}T${time}` : '';
  }
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})[\s,]+(.+)$/);
  if (!m) return '';
  const date = dateDisplayToISO(`${m[1]}/${m[2]}/${m[3]}`);
  const time = normalizeTime(m[4]);
  return date && time ? `${date}T${time}` : '';
}

/** Canonical displayed date + time, or the trimmed raw text when it cannot be parsed. */
export function datetimeDisplayValue(value: string): string {
  const local = datetimeDisplayToLocalInput(value);
  return local ? localInputToDatetimeDisplay(local) : String(value ?? '').trim();
}

/** Short Cairo-local label for "last updated" stamps (DD/MM HH:MM). */
export function stampLabel(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const day = dateISO(ms);
  const p = parts(ms, { hour: '2-digit', minute: '2-digit' });
  return `${day.slice(8, 10)}/${day.slice(5, 7)} ${p.hour}:${p.minute}`;
}

function blankRow(def: FormDef): Record<string, string> {
  const row: Record<string, string> = {};
  for (const col of def.columns ?? []) {
    if (!col.compute) row[col.key] = '';
  }
  return row;
}

/** Default value of a header/tag field for a brand-new document. */
function initialFieldValue(field: FormFieldDef, now: number): string {
  if (field.prefillNow) return nowHHMM(now);
  if (field.prefillToday) {
    if (field.type === 'datetime') return `${todayDMY(now)} ${nowHHMM(now)}`;
    if (field.type === 'time') return nowHHMM(now);
    return todayDMY(now);
  }
  return '';
}

/** Canonical stored/display form of a date/time/datetime field value. */
function canonicalFieldValue(field: FormFieldDef, value: string): string {
  if (field.type === 'date') return dateDisplayValue(value);
  if (field.type === 'time') return normalizeTime(value) || value.trim();
  if (field.type === 'datetime') return datetimeDisplayValue(value);
  return value;
}

/** A new, empty document for a form definition. */
export function createBlankData(def: FormDef, now: number = Date.now()): FormData {
  const isTags = def.layout === 'tags';
  // F-13 has no header fields: `fields` describes each of its four tag cards
  // and the values live in `tags`, so the shared `fields` map stays empty.
  const fields: Record<string, string> = {};
  if (!isTags) {
    for (const f of def.fields) {
      fields[f.key] = initialFieldValue(f, now);
    }
  }

  const rows: Array<Record<string, string>> = [];
  if (!isTags) {
    const count = def.rowCount ?? 0;
    for (let i = 0; i < count; i += 1) rows.push(blankRow(def));
  }

  const choices: Record<string, string | string[]> = {};
  for (const group of def.choices ?? []) {
    if (group.kind === 'amounts') {
      for (const opt of group.options) choices[opt.value] = '';
    } else if (group.kind === 'multi') {
      const allowed = new Set(group.options.map((o) => o.value));
      choices[group.key] = (group.defaults ?? []).filter((v) => allowed.has(v));
    } else {
      const allowed = new Set(group.options.map((o) => o.value));
      const preset = group.defaults && group.defaults[0];
      choices[group.key] = preset && allowed.has(preset) ? preset : '';
    }
  }

  let tags: Array<Record<string, string>> | undefined;
  if (isTags) {
    tags = (def.tags ?? []).map(() => {
      const tag: Record<string, string> = {};
      for (const f of def.fields) tag[f.key] = initialFieldValue(f, now);
      return tag;
    });
  }

  return {
    fields,
    rows,
    choices,
    notes: '',
    sigs: (def.signatures ?? []).map(() => ({ name: '', sign: '', date: '' })),
    ...(tags ? { tags } : {}),
  };
}

/**
 * Coerce stored JSON (server row or local draft) back into a complete FormData
 * for the current definition. Unknown keys, wrong types and out-of-range option
 * values are dropped; missing fields fall back to a blank document.
 */
export function normalizeFormData(def: FormDef, raw: unknown, now: number = Date.now()): FormData {
  const base = createBlankData(def, now);
  if (!isRecord(raw)) return base;

  if (def.layout !== 'tags' && isRecord(raw.fields)) {
    for (const f of def.fields) {
      if (raw.fields[f.key] !== undefined) {
        base.fields[f.key] = canonicalFieldValue(f, str(raw.fields[f.key]));
      }
    }
  }

  const rawRows: unknown[] = Array.isArray(raw.rows) ? raw.rows : [];
  if (rawRows.length > 0 && def.layout !== 'tags') {
    const rowCount = def.rowCount ?? 0;
    base.rows = base.rows.map((blank, rowIndex) => {
      const src = rawRows[rowIndex];
      const row = { ...blank };
      if (isRecord(src)) {
        for (const col of def.columns ?? []) {
          if (col.compute) continue;
          if (src[col.key] !== undefined) {
            const v = str(src[col.key], col.type === 'textarea' ? 800 : FIELD_MAX);
            row[col.key] = col.type === 'date' ? dateDisplayValue(v) : v;
          }
        }
      }
      return row;
    });
    if (base.rows.length !== rowCount) base.rows = base.rows.slice(0, rowCount);
  }

  if (isRecord(raw.choices)) {
    for (const group of def.choices ?? []) {
      if (group.kind === 'amounts') {
        for (const opt of group.options) {
          const v = raw.choices[opt.value];
          if (v !== undefined && typeof v !== 'object') base.choices[opt.value] = str(v, 60);
        }
      } else if (group.kind === 'multi') {
        const allowed = group.options.map((o) => o.value);
        const v = raw.choices[group.key];
        if (Array.isArray(v)) {
          base.choices[group.key] = Array.from(
            new Set(v.filter((x): x is string => typeof x === 'string' && allowed.includes(x)))
          );
        }
      } else {
        const allowed = new Set(group.options.map((o) => o.value));
        const v = raw.choices[group.key];
        if (typeof v === 'string' && allowed.has(v)) base.choices[group.key] = v;
      }
    }
  }

  base.notes = typeof raw.notes === 'string' ? raw.notes.slice(0, NOTES_MAX) : '';

  const rawSigs: unknown[] = Array.isArray(raw.sigs) ? raw.sigs : [];
  if (rawSigs.length > 0) {
    base.sigs = base.sigs.map((blank, i) => {
      const src = rawSigs[i];
      if (!isRecord(src)) return blank;
      return { name: str(src.name, 160), sign: str(src.sign, 160), date: str(src.date, 40) };
    });
  }

  if (base.tags) {
    const srcTags: unknown[] = Array.isArray(raw.tags) ? raw.tags : [];
    base.tags = base.tags.map((blank, i) => {
      const src = srcTags[i];
      const tag = { ...blank };
      if (isRecord(src)) {
        for (const f of def.fields) {
          if (src[f.key] !== undefined) tag[f.key] = canonicalFieldValue(f, str(src[f.key]));
        }
      }
      return tag;
    });
  }

  return base;
}

/**
 * Parse a user-entered number. Accepts Latin and Arabic-Indic digits, Arabic
 * decimal/thousands separators, spaces and an optional sign. Returns null when
 * the text is blank or not a plain number.
 */
export function parseNumber(input: unknown): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (typeof input !== 'string') return null;
  let s = input.trim();
  if (!s) return null;
  s = s
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',')
    .replace(/\u2212/g, '-')
    .replace(/[\s\u00A0\u202F]/g, '');

  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    // Latin thousands grouping: 1,234 / 1,234.5 / ١٬٢٥٠٫٥ after normalisation.
    s = s.replace(/,/g, '');
  } else if (s.includes(',') && !s.includes('.')) {
    // A single comma with one to three decimals (12,5) is read as a decimal comma.
    if (/^[+-]?\d+,\d{1,3}$/.test(s)) s = s.replace(',', '.');
    else return null;
  } else if (s.includes(',')) {
    return null;
  }

  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Format a computed number with grouping and at most two decimals. */
export function formatNumber(n: number, opts: { signed?: boolean; maxFrac?: number } = {}): string {
  if (!Number.isFinite(n)) return '';
  const maxFrac = opts.maxFrac ?? 2;
  const rounded = Number(n.toFixed(maxFrac));
  const body = Math.abs(rounded).toLocaleString('en-US', { maximumFractionDigits: maxFrac });
  if (rounded < 0) return `-${body}`;
  if (rounded > 0 && opts.signed) return `+${body}`;
  return body;
}

export function computeNumber(col: ColumnDef, row: Record<string, string>): number | null {
  if (!col.from) return null;
  const [leftKey, rightKey] = col.from;
  const left = parseNumber(row[leftKey]);
  const right = parseNumber(row[rightKey]);
  if (left == null || right == null) return null;
  if (col.compute === 'lineTotal') return left * right;
  if (col.compute === 'difference') return left - right;
  return null;
}

/** Display value of a computed cell, or '' when its inputs are incomplete. */
export function computeCell(col: ColumnDef, row: Record<string, string>): string {
  const n = computeNumber(col, row);
  if (n == null) return '';
  return formatNumber(n, { signed: col.compute === 'difference' });
}

/** Sum of a computed column over all rows; null when no row has a value. */
export function sumComputedColumn(def: FormDef, data: FormData, columnKey: string): number | null {
  const col = (def.columns ?? []).find((c) => c.key === columnKey);
  if (!col || !col.compute) return null;
  let sum = 0;
  let seen = false;
  for (const row of data.rows) {
    const n = computeNumber(col, row);
    if (n == null) continue;
    sum += n;
    seen = true;
  }
  return seen ? sum : null;
}

export function computedColumns(def: FormDef): ColumnDef[] {
  return (def.columns ?? []).filter((c) => c.compute);
}

/** Document number / date shown in lists and used for the PDF file name. */
export function docMeta(def: FormDef, data: FormData): { docNumber: string | null; docDate: string | null } {
  const clean = (value: string | undefined, max: number): string | null => {
    const v = (value ?? '').replace(/\s+/g, ' ').trim();
    return v ? v.slice(0, max) : null;
  };
  return {
    docNumber: clean(def.docNumberKey ? data.fields[def.docNumberKey] : '', 80),
    docDate: clean(def.docDateKey ? data.fields[def.docDateKey] : '', 40),
  };
}

/**
 * Suggested document title when the browser prints/saves as PDF. Illegal
 * filename characters are replaced; Arabic stays intact.
 */
export function fileBaseName(def: FormDef, data: FormData, now: number = Date.now()): string {
  const meta = docMeta(def, data);
  const ref = meta.docNumber || (meta.docDate ? meta.docDate.replace(/\//g, '-') : todayDMY(now).replace(/\//g, '-'));
  const raw = `${def.code} - ${def.ar} - ${ref}`;
  return raw
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}
