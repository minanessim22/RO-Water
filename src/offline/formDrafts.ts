/**
 * Local safety net for the department forms: the unsaved edits of the form
 * currently open are mirrored to localStorage so a refresh, an accidental
 * navigation or a lost connection does not lose work. Drafts are user-scoped
 * and wiped by OfflineStorage.clearUserData() on sign-out / account change.
 */
import type { FormData } from '../domain/forms.ts';

export const FORM_DRAFT_PREFIX = 'plantlog_formdraft:';

export interface FormDraft {
  id: string | null;
  /** Last revision seen for a saved document; absent for a brand-new draft. */
  rev?: number | null;
  data: FormData;
  at: number;
}

function draftKey(formCode: string): string {
  return FORM_DRAFT_PREFIX + formCode;
}

export function loadFormDraft(formCode: string): FormDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(formCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const p = parsed as { id?: unknown; rev?: unknown; data?: unknown; at?: unknown };
    if (typeof p.data !== 'object' || p.data === null) return null;
    const id = typeof p.id === 'string' && p.id ? p.id : null;
    const rev = typeof p.rev === 'number' && Number.isInteger(p.rev) && p.rev > 0 ? p.rev : null;
    return {
      id,
      rev,
      data: p.data as FormData,
      at: typeof p.at === 'number' ? p.at : 0,
    };
  } catch {
    return null;
  }
}

/** Draft JSON is tiny; the caller debounces keystrokes. */
export function saveFormDraft(formCode: string, draft: FormDraft): void {
  try {
    localStorage.setItem(draftKey(formCode), JSON.stringify(draft));
  } catch {
    // Storage may be full or blocked (private mode); saving still works online.
  }
}

export function clearFormDraft(formCode: string): void {
  try {
    localStorage.removeItem(draftKey(formCode));
  } catch {
    // ignore
  }
}
