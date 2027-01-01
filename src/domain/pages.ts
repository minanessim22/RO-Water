/**
 * Per-user page access. Administrators choose which pages an account may use
 * from Administration · Users & access. `user_roles.pages` stores the choice;
 * a missing value (older rows / legacy clients) means every page so existing
 * accounts keep their access. Administrators always have every page, and the
 * role still controls what a user can do inside an allowed page (viewer is
 * read-only, editor can write, ...). Home is always available as the hub.
 */
import { isAdminRole, type AppRole } from './roles.ts';

export const PAGE_KEYS = [
  'water',
  'inventory',
  'production',
  'analysis',
  'forms',
  'timesheet',
] as const;

export type PageKey = (typeof PAGE_KEYS)[number];

export interface PageMeta {
  key: PageKey;
  label: string;
  description: string;
}

export const PAGE_META: Record<PageKey, PageMeta> = {
  water: {
    key: 'water',
    label: 'Water Station',
    description:
      'Shift log, tank levels, Line Sample, Blend calculator and TDS limits.',
  },
  inventory: {
    key: 'inventory',
    label: 'Inventory & Traceability',
    description: 'Batches, movements, master data, labels and the staff trace view.',
  },
  production: {
    key: 'production',
    label: 'Daily Production',
    description: 'Daily production and waste reports.',
  },
  analysis: {
    key: 'analysis',
    label: 'Analysis',
    description: 'Analytics, transfer time and performance trends.',
  },
  forms: {
    key: 'forms',
    label: 'Forms & Documents',
    description: 'Department forms, documents and the saved-documents register.',
  },
  timesheet: {
    key: 'timesheet',
    label: 'My Timesheet',
    description: 'Personal attendance, schedule and overtime (also needs the Timesheet switch).',
  },
};

export const ALL_PAGES: PageKey[] = [...PAGE_KEYS];

/**
 * Normalise a pages value from the database / API into known keys.
 * Missing (null/undefined) means "all pages" (backward compatible); an empty
 * array means the account has no pages enabled.
 */
export function normalizePages(value: unknown): PageKey[] {
  if (value === null || value === undefined) return [...PAGE_KEYS];
  let raw: unknown[] = [];
  if (Array.isArray(value)) {
    raw = value;
  } else if (typeof value === 'string') {
    raw = value
      .replace(/[{}\[\]"]/g, '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  } else {
    return [...PAGE_KEYS];
  }
  const wanted = new Set(raw.map((entry) => String(entry)));
  return PAGE_KEYS.filter((key) => wanted.has(key));
}

export function isPageKey(value: unknown): value is PageKey {
  return typeof value === 'string' && (PAGE_KEYS as readonly string[]).includes(value);
}

/**
 * Whether an account may use a page. Administrators always can; signed-out
 * users cannot; otherwise the stored selection decides.
 */
export function canUsePage(
  role: AppRole | null | undefined,
  pages: readonly PageKey[] | null | undefined,
  page: PageKey
): boolean {
  if (!role) return false;
  if (isAdminRole(role)) return true;
  const allowed = pages ?? PAGE_KEYS;
  return allowed.includes(page);
}

/** Short summary for the Users & access row. */
export function pageAccessLabel(pages: readonly PageKey[] | null | undefined): string {
  const list = normalizePages(pages);
  if (list.length === 0) return 'No pages';
  if (list.length === PAGE_KEYS.length) return 'All pages';
  return `${list.length} of ${PAGE_KEYS.length} pages`;
}
