/**
 * Administrator-only user/role management (`public.user_roles`).
 * RLS lets administrators read every row and update role/timesheet; regular
 * accounts only see their own row. The API never touches passwords or auth
 * users — only the access row.
 */
import { supabase } from './supabase.ts';
import { normalizeStoredRole, type StoredRole } from '../domain/roles.ts';

const REP = 'return=representation';

export interface UserAccess {
  user_id: string;
  email: string;
  role: StoredRole;
  timesheet: boolean;
}

type Row = Record<string, unknown>;

export function mapUserAccess(row: Row): UserAccess {
  return {
    user_id: String(row.user_id ?? ''),
    email: String(row.email ?? ''),
    role: normalizeStoredRole(row.role),
    timesheet: row.timesheet === true,
  };
}

/** All access rows, sorted by e-mail. Admin RLS is required to see all. */
export async function listUserAccess(): Promise<UserAccess[]> {
  const rows = await supabase.api<Row[]>(
    'GET',
    'user_roles?select=user_id,email,role,timesheet&order=email.asc'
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
