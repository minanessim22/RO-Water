/**
 * Audit-log helpers for the administrator workspace. Turns the structured
 * `audit_log` rows written by database triggers into labels and readable
 * before → after change lines, and filters entries by category / search.
 */
import { MOVEMENT_META } from './inventory.ts';
import { normalizeStoredRole, ROLE_META } from './roles.ts';
import { PAGE_KEYS, PAGE_META, normalizePages } from './pages.ts';

export type AuditTone = 'teal' | 'blue' | 'amber' | 'rose' | 'gray';
export type AuditCategory = 'movements' | 'batches' | 'access' | 'other';
export type AuditFilter = 'all' | 'movements' | 'batches' | 'access';

export interface AuditActionMeta {
  label: string;
  tone: AuditTone;
  category: AuditCategory;
}

const ACTION_META: Record<string, AuditActionMeta> = {
  'movement.update': { label: 'Movement edited', tone: 'amber', category: 'movements' },
  'movement.delete': { label: 'Movement deleted', tone: 'rose', category: 'movements' },
  'batch.identity': { label: 'Batch identity', tone: 'amber', category: 'batches' },
  'batch.details': { label: 'Batch details', tone: 'teal', category: 'batches' },
  'access.update': { label: 'Access changed', tone: 'teal', category: 'access' },
  'access.delete': { label: 'Access removed', tone: 'rose', category: 'access' },
  'user.create': { label: 'User added', tone: 'teal', category: 'access' },
  'user.delete': { label: 'User deleted', tone: 'rose', category: 'access' },
};

export function auditActionMeta(action: string): AuditActionMeta {
  return (
    ACTION_META[action] ?? {
      label: action ? action.replace(/[._]/g, ' ') : 'Change',
      tone: 'gray',
      category: 'other',
    }
  );
}

export function auditCategory(action: string): AuditCategory {
  return auditActionMeta(action).category;
}

export const AUDIT_FILTERS: Array<{ value: AuditFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'movements', label: 'Inventory movements' },
  { value: 'batches', label: 'Batches' },
  { value: 'access', label: 'Users & access' },
];

export interface AuditChangeLine {
  label: string;
  /** Value before the change; for create/delete entries it is the recorded value. */
  before: string;
  /** Value after the change. Omitted for created/deleted values. */
  after?: string;
}

type Dict = Record<string, unknown>;

const asDict = (value: unknown): Dict =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Dict) : {};

const asText = (value: unknown): string =>
  value === null || value === undefined || value === '' ? '—' : String(value);

const asKind = (value: unknown): string => {
  const key = String(value ?? '');
  const meta = MOVEMENT_META[key as keyof typeof MOVEMENT_META];
  return meta ? meta.en : asText(value);
};

const asRole = (value: unknown): string => ROLE_META[normalizeStoredRole(value)].label;

const asToggle = (value: unknown): string => (value === true ? 'Enabled' : 'Disabled');

const asPages = (value: unknown): string => {
  const list = normalizePages(value);
  if (list.length === 0) return 'None';
  if (list.length === PAGE_KEYS.length) return 'All pages';
  return list.map((key) => PAGE_META[key].label).join(', ');
};

/**
 * Readable change lines for one audit entry. `details` is whatever the trigger
 * stored (`before`/`after` objects, or flat fields for user.create). Unknown
 * actions or malformed details simply produce no lines — the summary remains.
 */
export function auditChangeLines(action: string, details: unknown): AuditChangeLine[] {
  const d = asDict(details);
  const before = asDict(d.before);
  const after = asDict(d.after);
  const lines: AuditChangeLine[] = [];
  const pushDiff = (label: string, b: string, a: string) => {
    if (b !== a) lines.push({ label, before: b, after: a });
  };

  if (action === 'movement.update' || action === 'movement.delete') {
    const fields: Array<[string, string]> = [
      ['kind', 'Type'],
      ['qty', 'Quantity'],
      ['ref_no', 'Reference'],
      ['note', 'Note'],
    ];
    for (const [key, label] of fields) {
      if (key === 'kind') {
        if (action === 'movement.delete') lines.push({ label, before: asKind(before[key]) });
        else pushDiff(label, asKind(before[key]), asKind(after[key]));
      } else if (action === 'movement.delete') {
        lines.push({ label, before: asText(before[key]) });
      } else {
        pushDiff(label, asText(before[key]), asText(after[key]));
      }
    }
    return lines;
  }

  if (action === 'batch.identity' || action === 'batch.details') {
    const fields: Array<[string, string]> = [
      ['batch_no', 'Batch number'],
      ['item', 'Item'],
      ['warehouse', 'Warehouse'],
      ['status', 'Status'],
      ['production_date', 'Production date'],
      ['expiry_date', 'Expiry date'],
      ['qc_ref', 'QC reference'],
      ['notes', 'Notes'],
    ];
    for (const [key, label] of fields) {
      pushDiff(label, asText(before[key]), asText(after[key]));
    }
    return lines;
  }

  if (action === 'access.update') {
    pushDiff('Role', asRole(before.role), asRole(after.role));
    pushDiff('Timesheet', asToggle(before.timesheet), asToggle(after.timesheet));
    pushDiff('Pages', asPages(before.pages), asPages(after.pages));
    return lines;
  }

  if (action === 'user.create') {
    lines.push({ label: 'E-mail', before: asText(d.email) });
    lines.push({ label: 'Role', before: asRole(d.role) });
    lines.push({ label: 'Timesheet', before: asToggle(d.timesheet) });
    if (d.pages !== undefined) lines.push({ label: 'Pages', before: asPages(d.pages) });
    return lines;
  }

  if (action === 'user.delete' || action === 'access.delete') {
    const snapshot = Object.keys(before).length ? before : d;
    lines.push({ label: 'E-mail', before: asText(snapshot.email) });
    lines.push({ label: 'Role', before: asRole(snapshot.role) });
    lines.push({ label: 'Timesheet', before: asToggle(snapshot.timesheet) });
    if (snapshot.pages !== undefined) lines.push({ label: 'Pages', before: asPages(snapshot.pages) });
    return lines;
  }

  return lines;
}

export interface AuditSearchable {
  action: string;
  actor_email: string;
  summary: string;
}

/** Filter by category and free-text tokens (action, label, actor, summary). */
export function filterAuditEntries<T extends AuditSearchable>(
  entries: T[],
  filter: AuditFilter,
  query: string
): T[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (filter !== 'all' && auditCategory(entry.action) !== filter) return false;
    if (!tokens.length) return true;
    const haystack = `${entry.action} ${auditActionMeta(entry.action).label} ${entry.actor_email} ${entry.summary}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}
