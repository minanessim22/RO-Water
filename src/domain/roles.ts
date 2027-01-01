/**
 * Access roles shared by the UI and the Supabase enum `public.app_role`.
 *   pending → account exists but cannot sign in yet
 *   viewer  → read-only
 *   editor  → create/edit factory data (existing workflow permissions)
 *   admin   → everything editor can do, plus user/role management, all
 *             timesheets, and inventory overrides (ledger corrections and
 *             batch identity fixes)
 */

export type AppRole = 'viewer' | 'editor' | 'admin';
export type StoredRole = AppRole | 'pending';
export type RoleTone = 'gray' | 'blue' | 'teal' | 'amber';

export const STORED_ROLES: StoredRole[] = ['pending', 'viewer', 'editor', 'admin'];

export const ROLE_META: Record<
  StoredRole,
  { label: string; description: string; tone: RoleTone }
> = {
  pending: {
    label: 'Pending',
    description: 'Cannot sign in until an administrator approves the account.',
    tone: 'gray',
  },
  viewer: {
    label: 'Viewer',
    description: 'Read-only access to factory data.',
    tone: 'blue',
  },
  editor: {
    label: 'Editor',
    description: 'Creates and edits factory data, forms, production and stock.',
    tone: 'teal',
  },
  admin: {
    label: 'Administrator',
    description:
      'Full access, plus users & access management and inventory corrections.',
    tone: 'amber',
  },
};

/** Convert a value from Supabase/api into a known access role (or null). */
export function normalizeAppRole(value: unknown): AppRole | null {
  return value === 'viewer' || value === 'editor' || value === 'admin' ? value : null;
}

/** Convert a value into a stored role; unknown values become pending. */
export function normalizeStoredRole(value: unknown): StoredRole {
  return value === 'viewer' || value === 'editor' || value === 'admin'
    ? value
    : 'pending';
}

/** Editors and administrators may write (existing editor workflow). */
export function canEditRole(role: AppRole | null | undefined): boolean {
  return role === 'editor' || role === 'admin';
}

/** Only administrators may manage users and use inventory overrides. */
export function isAdminRole(role: AppRole | null | undefined): boolean {
  return role === 'admin';
}

/** Short badge shown in the Water Station sidebar. */
export function roleBadgeLabel(role: AppRole | null | undefined): string {
  return role === 'admin' ? 'Admin' : role === 'editor' ? 'Editor' : 'Viewer';
}

/** Access pill shown on the Home hero. */
export function roleAccessLabel(role: AppRole | null | undefined): string {
  return role === 'admin'
    ? 'Administrator access'
    : role === 'editor'
      ? 'Editor access'
      : 'Viewer access';
}
