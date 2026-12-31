/**
 * Saved department-form documents in Supabase (`public.form_documents`).
 * Reads are allowed for approved viewers/editors; writes are editor-only and
 * enforced by RLS. Updates carry the last known `rev` so two editors cannot
 * silently overwrite each other (0 rows → conflict).
 */
import { supabase } from './supabase.ts';
import type { DeptId, FormData } from '../domain/forms.ts';

export interface FormDocRow {
  id: string;
  form_code: string;
  department: DeptId;
  title: string;
  doc_number: string | null;
  doc_date: string | null;
  data: FormData;
  rev: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaveFormDocInput {
  id?: string;
  rev?: number;
  form_code: string;
  department: DeptId;
  title: string;
  doc_number: string | null;
  doc_date: string | null;
  data: FormData;
}

/** The row changed (or vanished) since it was loaded. */
export class FormDocConflictError extends Error {
  constructor() {
    super('conflict');
    this.name = 'FormDocConflictError';
  }
}

export class FormDocSaveError extends Error {
  status?: number;
  constructor(status?: number) {
    super('save failed');
    this.name = 'FormDocSaveError';
    this.status = status;
  }
}

/** Newest 200 documents for one form code. */
export async function listFormDocs(formCode: string): Promise<FormDocRow[]> {
  const rows = await supabase.api<FormDocRow[]>(
    'GET',
    `form_documents?select=*&form_code=eq.${encodeURIComponent(formCode)}&order=updated_at.desc&limit=200`
  );
  return Array.isArray(rows) ? rows : [];
}

/**
 * Newest saved documents across every form and department. Used by the
 * Forms & Documents register (search + multi-filter); callers should not
 * assume the list fits any particular form. Capped at 1,000 rows to stay
 * within PostgREST's default response limit.
 */
export async function listAllFormDocs(): Promise<FormDocRow[]> {
  const rows = await supabase.api<FormDocRow[]>(
    'GET',
    'form_documents?select=*&order=updated_at.desc&limit=1000'
  );
  return Array.isArray(rows) ? rows : [];
}

export async function saveFormDoc(input: SaveFormDocInput): Promise<FormDocRow> {
  const body = {
    form_code: input.form_code,
    department: input.department,
    title: input.title,
    doc_number: input.doc_number,
    doc_date: input.doc_date,
    data: input.data,
  };

  if (input.id) {
    const revFilter = typeof input.rev === 'number' ? `&rev=eq.${input.rev}` : '';
    const rows = await supabase.api<FormDocRow[]>(
      'PATCH',
      `form_documents?id=eq.${encodeURIComponent(input.id)}${revFilter}&select=*`,
      body,
      true,
      'return=representation'
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) {
      // Either another editor saved first (rev mismatch) or the row was deleted.
      if (typeof input.rev === 'number') throw new FormDocConflictError();
      throw new FormDocSaveError(409);
    }
    return row;
  }

  const rows = await supabase.api<FormDocRow[]>(
    'POST',
    'form_documents?select=*',
    body,
    true,
    'return=representation'
  );
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) throw new FormDocSaveError(500);
  return row;
}

export async function deleteFormDoc(id: string): Promise<void> {
  const rows = await supabase.api<FormDocRow[]>(
    'DELETE',
    `form_documents?id=eq.${encodeURIComponent(id)}`,
    undefined,
    true,
    'return=representation'
  );
  if (!Array.isArray(rows) || rows.length === 0) throw new FormDocSaveError(403);
}
