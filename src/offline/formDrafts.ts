/**
 * In-memory safety net for the department forms.
 *
 * Unsaved edits survive switching between app screens inside the same browser
 * tab (the forms workspace unmounts when another destination is opened) without
 * ever being written to localStorage or sessionStorage. Form values returned by
 * Supabase therefore stay in memory only and leave the browser with the tab.
 * The workspace warns before a page unload while it is dirty.
 *
 * Sign-out and account switches drop these drafts (`clearAllFormDrafts` is
 * called from AppContext), so a shared device never hands them to the next user.
 */
import type { FormData } from '../domain/forms.ts';

export interface FormDraft {
  id: string | null;
  /** Last revision seen for a saved document; absent for a brand-new draft. */
  rev?: number | null;
  data: FormData;
  at: number;
}

const drafts = new Map<string, FormDraft>();

function copyDraft(draft: FormDraft): FormDraft {
  return { id: draft.id, rev: draft.rev ?? null, data: draft.data, at: draft.at };
}

export function loadFormDraft(formCode: string): FormDraft | null {
  const draft = drafts.get(formCode);
  return draft ? copyDraft(draft) : null;
}

/** Kept synchronous and cheap; the caller debounces keystrokes. */
export function saveFormDraft(formCode: string, draft: FormDraft): void {
  drafts.set(formCode, copyDraft(draft));
}

export function clearFormDraft(formCode: string): void {
  drafts.delete(formCode);
}

/** Drop every in-memory draft (sign-out / account change / tests). */
export function clearAllFormDrafts(): void {
  drafts.clear();
}
