/**
 * Administrator-only user/role management.
 * RLS lets administrators read every `user_roles` row and update role /
 * timesheet; regular accounts only see their own row. Creating and deleting
 * sign-in accounts goes through the admin-checked SECURITY DEFINER RPCs
 * `admin_create_user` / `admin_delete_user` (the auth schema is never touched
 * directly from the browser, and passwords are hashed server-side).
 */
import { supabase } from './supabase.ts';
import { normalizeStoredRole, type StoredRole } from '../domain/roles.ts';
import { normalizePages, type PageKey } from '../domain/pages.ts';

const REP = 'return=representation';

export interface UserAccess {
  user_id: string;
  email: string;
  role: StoredRole;
  timesheet: boolean;
  /** Pages this account may use (administrators always have all). */
  pages: PageKey[];
}

type Row = Record<string, unknown>;

export function mapUserAccess(row: Row): UserAccess {
  return {
    user_id: String(row.user_id ?? ''),
    email: String(row.email ?? ''),
    role: normalizeStoredRole(row.role),
    timesheet: row.timesheet === true,
    pages: normalizePages(row.pages),
  };
}

/** All access rows, sorted by e-mail. Admin RLS is required to see all. */
export async function listUserAccess(): Promise<UserAccess[]> {
  const rows = await supabase.api<Row[]>(
    'GET',
    'user_roles?select=user_id,email,role,timesheet,pages&order=email.asc'
  );
  return (Array.isArray(rows) ? rows : []).map(mapUserAccess);
}

/**
 * Change one account's role and timesheet flag. Throws when no row was
 * updated (not an admin / row vanished) so the UI never shows a false success.
 */
export async function updateUserAccess(
  userId: string,
  role: StoredRole,
  timesheet: boolean
): Promise<UserAccess> {
  const rows = await supabase.api<Row[]>(
    'PATCH',
    `user_roles?user_id=eq.${encodeURIComponent(userId)}`,
    { role, timesheet },
    true,
    REP
  );
  if (!rows || !rows[0]) throw new Error('access_update_failed');
  return mapUserAccess(rows[0]);
}

/**
 * Save the pages an account may use. Administrators always have every page;
 * the database enforces known page keys and keeps the role rules.
 */
export async function updateUserPages(
  userId: string,
  pages: PageKey[]
): Promise<UserAccess> {
  const rows = await supabase.api<Row[]>(
    'PATCH',
    `user_roles?user_id=eq.${encodeURIComponent(userId)}`,
    { pages },
    true,
    REP
  );
  if (!rows || !rows[0]) throw new Error('access_update_failed');
  return mapUserAccess(rows[0]);
}

export interface CreateUserInput {
  email: string;
  password: string;
  role: StoredRole;
  timesheet: boolean;
}

/**
 * Create a sign-in account (e-mail + password) and its access row. Validates
 * and hashes the password on the database; errors carry the server message
 * (`USER_EMAIL_TAKEN`, `USER_PASSWORD_TOO_SHORT`, …) for the UI to map.
 */
export async function createUserAccess(input: CreateUserInput): Promise<UserAccess> {
  const raw = await supabase.api<Row>(
    'POST',
    'rpc/admin_create_user',
    {
      p_email: input.email.trim(),
      p_password: input.password,
      p_role: input.role,
      p_timesheet: input.timesheet,
    },
    true,
    REP
  );
  if (!raw) throw new Error('user_create_failed');
  return mapUserAccess(raw);
}

/**
 * Permanently delete a sign-in account. The database removes the auth user
 * (cascading its identity and access row) and refuses self-deletion and
 * removing the last administrator.
 */
export async function deleteUserAccess(userId: string): Promise<void> {
  await supabase.api<unknown>(
    'POST',
    'rpc/admin_delete_user',
    { p_user_id: userId },
    true,
    REP
  );
}
