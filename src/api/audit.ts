/**
 * Administrator-only audit log (`public.audit_log`). RLS allows SELECT for
 * administrators only; rows are written by database triggers and functions and
 * cannot be inserted, updated or deleted through the API.
 */
import { supabase } from './supabase.ts';

type Row = Record<string, unknown>;

export interface AuditEntry {
  id: string;
  created_at: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  details: unknown;
}

const str = (value: unknown): string => (value == null ? '' : String(value));

export function mapAuditEntry(row: Row): AuditEntry {
  let details: unknown = row.details;
  if (typeof details === 'string') {
    try {
      details = JSON.parse(details);
    } catch {
      details = {};
    }
  }
  return {
    id: str(row.id),
    created_at: str(row.created_at),
    actor_email: str(row.actor_email),
    action: str(row.action),
    entity_type: str(row.entity_type),
    entity_id: str(row.entity_id),
    summary: str(row.summary),
    details: details ?? {},
  };
}

export async function fetchAuditLog(limit = 200): Promise<AuditEntry[]> {
  const safe = Math.min(Math.max(1, Math.floor(limit)), 500);
  const rows = await supabase.api<Row[]>(
    'GET',
    `audit_log?select=id,created_at,actor_email,action,entity_type,entity_id,summary,details&order=created_at.desc&limit=${safe}`
  );
  return (Array.isArray(rows) ? rows : []).map(mapAuditEntry);
}
