import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { userIdFromSession } from '../../domain/jwt.ts';
import {
  ROLE_META,
  STORED_ROLES,
  normalizeStoredRole,
  type StoredRole,
} from '../../domain/roles.ts';
import {
  createUserAccess,
  deleteUserAccess,
  listUserAccess,
  updateUserAccess,
  updateUserPages,
} from '../../api/adminUsers.ts';
import type { UserAccess } from '../../api/adminUsers.ts';
import {
  PAGE_KEYS,
  PAGE_META,
  normalizePages,
  pageAccessLabel,
  type PageKey,
} from '../../domain/pages.ts';
import { fetchAuditLog } from '../../api/audit.ts';
import type { AuditEntry } from '../../api/audit.ts';
import {
  AUDIT_FILTERS,
  auditActionMeta,
  auditCategory,
  auditChangeLines,
  filterAuditEntries,
} from '../../domain/audit.ts';
import type { AuditFilter } from '../../domain/audit.ts';
import { ModalDialog } from '../modals/ModalDialog.tsx';
import { InvIcon } from '../inventory/icons.tsx';
import './admin.css';

interface RoleDraft {
  role: StoredRole;
  timesheet: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function adminErrorMessage(error: unknown): string {
  const e = error as { status?: number; net?: boolean; message?: string } | null;
  const raw = String(e?.message ?? '');
  if (raw.includes('LAST_ADMIN_REQUIRED')) {
    return 'You cannot remove the last administrator. Promote another account first.';
  }
  if (raw.includes('CANNOT_DELETE_SELF')) {
    return 'You cannot delete your own account.';
  }
  if (raw.includes('USER_EMAIL_TAKEN')) {
    return 'An account with this e-mail already exists.';
  }
  if (raw.includes('USER_EMAIL_INVALID')) {
    return 'Enter a valid e-mail address.';
  }
  if (raw.includes('USER_PASSWORD_TOO_SHORT')) {
    return 'Password must be at least 8 characters.';
  }
  if (raw.includes('USER_PASSWORD_TOO_LONG')) {
    return 'Password must be 72 characters or fewer.';
  }
  if (raw.includes('USER_ROLE_INVALID')) {
    return 'Choose a valid role.';
  }
  if (raw.includes('USER_NOT_FOUND')) {
    return 'This account no longer exists. Refresh the list.';
  }
  if (raw.includes('ADMIN_REQUIRED') || raw.includes('access_update_failed')) {
    return 'Only administrators can change user access.';
  }
  if (raw.includes('user_roles_pages_allowed') || raw.includes('23514')) {
    return 'Page access contains an invalid page. Refresh the list and try again.';
  }
  if (e?.net) return 'No internet connection. Try again once you are online.';
  if (e?.status === 401 || e?.status === 403 || /permission|row-level/i.test(raw)) {
    return 'Only administrators can change user access.';
  }
  return 'Could not load or update user access. Please try again.';
}

function auditTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso || '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Cairo',
  }).format(date);
}

/**
 * Add-user dialog: creates the sign-in account (e-mail + password) and its
 * access row through the admin-checked database RPC. The password is hashed
 * on the database and is never stored, logged or shown again by the app.
 */
const AddUserDialog: React.FC<{
  onClose: () => void;
  onCreated: (user: UserAccess) => void;
}> = ({ onClose, onCreated }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newRole, setNewRole] = useState<StoredRole>('pending');
  const [timesheet, setTimesheet] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError('Enter a valid e-mail address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password.length > 72) {
      setError('Password must be 72 characters or fewer.');
      return;
    }
    if (!STORED_ROLES.includes(newRole)) {
      setError('Choose a valid role.');
      return;
    }

    setBusy(true);
    try {
      const created = await createUserAccess({
        email: cleanEmail,
        password,
        role: newRole,
        timesheet,
      });
      onCreated(created);
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog isOpen onClose={onClose} ariaLabel="Add user" className="adm-dialog">
      <form className="sheet adm-sheet" onSubmit={submit} noValidate>
        <div className="adm-sheet-head">
          <div>
            <span className="adm-sheet-kicker">Administration · new account</span>
            <h2>Add user</h2>
            <p>
              Creates a sign-in account immediately. Share the e-mail and password
              with the person through a secure channel.
            </p>
          </div>
          <button
            type="button"
            className="adm-icon-btn"
            onClick={onClose}
            aria-label="Close dialog"
            disabled={busy}
          >
            <InvIcon name="close" />
          </button>
        </div>

        <div className="adm-sheet-body">
          <div className="adm-form-grid">
            <label className="adm-field adm-field--full">
              <span className="adm-field-label">
                E-mail <i>*</i>
              </span>
              <input
                className="adm-input"
                name="new_email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="off"
                spellCheck={false}
                maxLength={160}
                autoFocus
              />
            </label>
            <label className="adm-field adm-field--full">
              <span className="adm-field-label">
                Password <i>*</i>
              </span>
              <input
                className="adm-input"
                name="new_password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                maxLength={72}
              />
              <span className="adm-field-hint">
                8–72 characters · hashed on the database, never shown again
              </span>
            </label>
            <label className="adm-field">
              <span className="adm-field-label">Role</span>
              <select
                className="adm-select"
                name="new_role"
                value={newRole}
                onChange={(e) => setNewRole(normalizeStoredRole(e.target.value))}
              >
                {STORED_ROLES.map((stored) => (
                  <option key={stored} value={stored}>
                    {ROLE_META[stored].label}
                  </option>
                ))}
              </select>
              <span className="adm-field-hint">
                Pending accounts cannot sign in until you change the role.
              </span>
            </label>
            <label className="adm-check adm-field">
              <input
                type="checkbox"
                name="new_timesheet"
                checked={timesheet}
                onChange={(e) => setTimesheet(e.target.checked)}
              />
              <span>
                <b>Timesheet access</b>
                <small>Let this account use the personal timesheet module.</small>
              </span>
            </label>
          </div>
          <p className="adm-sheet-note">
            <InvIcon name="lock" />
            The e-mail is marked confirmed, so the person can sign in straight away
            with the password you set. Share it through a secure channel — the app
            never shows or stores it again. New accounts start with every page;
            adjust them from the Pages column afterwards.
          </p>
          {error && (
            <div className="adm-form-error" role="alert">
              <InvIcon name="alert" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="adm-sheet-foot">
          <button
            type="button"
            className="adm-btn adm-btn--ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="adm-btn adm-btn--primary"
            disabled={busy}
          >
            {busy ? 'Creating…' : 'Create account'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};

/**
 * Per-user page access dialog: choose which pages an account may use. Home is
 * always the hub; role rules still apply inside an allowed page.
 */
const PagesDialog: React.FC<{
  user: UserAccess;
  onClose: () => void;
  onSaved: (user: UserAccess, message: string) => void;
}> = ({ user, onClose, onSaved }) => {
  const [selected, setSelected] = useState<PageKey[]>(() => normalizePages(user.pages));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = (key: PageKey) => {
    setSelected((prev) =>
      prev.includes(key)
        ? prev.filter((entry) => entry !== key)
        : PAGE_KEYS.filter((entry) => prev.includes(entry) || entry === key)
    );
    setError('');
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    const ordered = PAGE_KEYS.filter((key) => selected.includes(key));
    setBusy(true);
    try {
      const updated = await updateUserPages(user.user_id, ordered);
      onSaved(
        updated,
        `Page access updated for ${user.email || 'this account'} — ${pageAccessLabel(updated.pages)}.`
      );
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog isOpen onClose={onClose} ariaLabel="Page access" className="adm-dialog">
      <form className="sheet adm-sheet" onSubmit={submit} noValidate>
        <div className="adm-sheet-head">
          <div>
            <span className="adm-sheet-kicker">Administration · page access</span>
            <h2>Pages for {user.email || 'this account'}</h2>
            <p>
              Choose the pages this account can use. Home is always available as the hub;
              actions inside an allowed page still follow the role ({ROLE_META[user.role].label}).
            </p>
          </div>
          <button
            type="button"
            className="adm-icon-btn"
            onClick={onClose}
            aria-label="Close dialog"
            disabled={busy}
          >
            <InvIcon name="close" />
          </button>
        </div>
        <div className="adm-sheet-body">
          <div className="adm-page-actions">
            <button
              type="button"
              className="adm-btn adm-btn--ghost adm-btn--sm"
              onClick={() => {
                setSelected([...PAGE_KEYS]);
                setError('');
              }}
              disabled={busy}
            >
              Select all
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--ghost adm-btn--sm"
              onClick={() => {
                setSelected([]);
                setError('');
              }}
              disabled={busy}
            >
              Clear all
            </button>
            <span>{pageAccessLabel(selected)}</span>
          </div>

          <div className="adm-page-list">
            {PAGE_KEYS.map((key) => {
              const meta = PAGE_META[key];
              const checked = selected.includes(key);
              return (
                <label key={key} className={`adm-page-option${checked ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    name={`page_${key}`}
                    checked={checked}
                    onChange={() => toggle(key)}
                    aria-label={`Allow ${meta.label}`}
                  />
                  <span className="adm-page-text">
                    <b>{meta.label}</b>
                    <small>{meta.description}</small>
                  </span>
                </label>
              );
            })}
          </div>

          <p className="adm-sheet-note">
            <InvIcon name="lock" />
            Administrators always have every page. A user with no pages can still sign in to
            Home and will be asked to contact an administrator. The Timesheet switch also has
            to be enabled for the My Timesheet page.
          </p>

          {error && (
            <div className="adm-form-error" role="alert">
              <InvIcon name="alert" />
              <span>{error}</span>
            </div>
          )}
        </div>
        <div className="adm-sheet-foot">
          <button
            type="button"
            className="adm-btn adm-btn--ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save pages'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};

/**
 * Admin-only "Users & access" workspace.
 *  - Team access: list every account, approve/change roles, enable/disable
 *    timesheet access, add a sign-in account and delete an account.
 *  - Audit log: every administrator override and access change, read-only.
 * Your own access row and delete button are read-only here; the database also
 * refuses self-deletion and removing the last administrator.
 */
export const AdminView: React.FC = () => {
  const { role, session } = useApp();
  const selfId = session ? userIdFromSession(session) : '';

  const [tab, setTab] = useState<'access' | 'audit'>('access');
  const [rows, setRows] = useState<UserAccess[]>([]);
  const [drafts, setDrafts] = useState<Record<string, RoleDraft>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [savingId, setSavingId] = useState('');
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [pagesFor, setPagesFor] = useState<UserAccess | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState('');
  const [deletingId, setDeletingId] = useState('');

  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [auditFetched, setAuditFetched] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [auditQuery, setAuditQuery] = useState('');
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await listUserAccess();
      setRows(data);
      const next: Record<string, RoleDraft> = {};
      for (const row of data) {
        next[row.user_id] = { role: row.role, timesheet: row.timesheet };
      }
      setDrafts(next);
      setLoadError('');
    } catch (error) {
      setLoadError(adminErrorMessage(error));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const data = await fetchAuditLog();
      setAudit(data);
      setAuditError('');
    } catch (error) {
      setAuditError(adminErrorMessage(error));
    } finally {
      setAuditLoading(false);
      setAuditFetched(true);
    }
  }, []);

  useEffect(() => {
    if (role === 'admin') void load();
    else setLoading(false);
  }, [role, load]);

  useEffect(() => {
    if (role === 'admin' && tab === 'audit' && !auditFetched) void loadAudit();
  }, [role, tab, auditFetched, loadAudit]);

  const tokens = useMemo(
    () => query.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [query]
  );

  const visibleRows = useMemo(() => {
    if (!tokens.length) return rows;
    return rows.filter((row) => {
      const haystack = `${row.email} ${ROLE_META[row.role].label}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [rows, tokens]);

  const summary = useMemo(() => {
    const pending = rows.filter((r) => r.role === 'pending').length;
    const active = rows.length - pending;
    const admins = rows.filter((r) => r.role === 'admin').length;
    const ts = rows.filter((r) => r.timesheet).length;
    return { total: rows.length, pending, active, admins, ts };
  }, [rows]);

  const auditCounts = useMemo(() => {
    const counts: Record<AuditFilter, number> = {
      all: audit.length,
      movements: 0,
      batches: 0,
      access: 0,
    };
    for (const entry of audit) {
      const category = auditCategory(entry.action);
      if (category !== 'other') counts[category] += 1;
    }
    return counts;
  }, [audit]);

  const visibleAudit = useMemo(
    () => filterAuditEntries(audit, auditFilter, auditQuery),
    [audit, auditFilter, auditQuery]
  );

  const refreshAll = () => {
    setPendingDeleteId('');
    void load(true);
    void loadAudit();
  };

  const openAddUser = () => {
    setPendingDeleteId('');
    setNotice(null);
    setAddOpen(true);
  };

  const handleCreated = (created: UserAccess) => {
    setAddOpen(false);
    setNotice({
      tone: 'ok',
      text:
        created.role === 'pending'
          ? `Account ${created.email} added as Pending. It cannot sign in until you choose a role.`
          : `Account ${created.email} added as ${ROLE_META[created.role].label}. It can sign in now with the password you set.`,
    });
    void load(true);
    void loadAudit();
  };

  const handlePagesSaved = (updated: UserAccess, message: string) => {
    setRows((prev) =>
      prev.map((row) => (row.user_id === updated.user_id ? updated : row))
    );
    setPagesFor(null);
    setNotice({ tone: 'ok', text: message });
    void loadAudit();
  };

  const setDraft = (userId: string, patch: Partial<RoleDraft>) => {
    setDrafts((prev) => {
      const row = rows.find((r) => r.user_id === userId);
      if (!row) return prev;
      const current = prev[userId] ?? { role: row.role, timesheet: row.timesheet };
      return { ...prev, [userId]: { ...current, ...patch } };
    });
    setNotice(null);
    setPendingDeleteId('');
  };

  const save = async (row: UserAccess) => {
    if (row.user_id === selfId) return;
    const draft = drafts[row.user_id] ?? { role: row.role, timesheet: row.timesheet };
    if (draft.role === row.role && draft.timesheet === row.timesheet) return;
    setSavingId(row.user_id);
    setNotice(null);
    setPendingDeleteId('');
    try {
      const updated = await updateUserAccess(row.user_id, draft.role, draft.timesheet);
      setRows((prev) => prev.map((r) => (r.user_id === updated.user_id ? updated : r)));
      setDrafts((prev) => ({
        ...prev,
        [updated.user_id]: { role: updated.role, timesheet: updated.timesheet },
      }));
      setNotice({
        tone: 'ok',
        text: `Access updated for ${row.email || 'this account'} — ${ROLE_META[updated.role].label}.`,
      });
      void loadAudit();
    } catch (error) {
      setNotice({ tone: 'error', text: adminErrorMessage(error) });
    } finally {
      setSavingId('');
    }
  };

  const handleDelete = async (row: UserAccess) => {
    if (row.user_id === selfId || deletingId) return;
    if (pendingDeleteId !== row.user_id) {
      setPendingDeleteId(row.user_id);
      setNotice(null);
      return;
    }
    setPendingDeleteId('');
    setDeletingId(row.user_id);
    setNotice(null);
    try {
      await deleteUserAccess(row.user_id);
      setRows((prev) => prev.filter((r) => r.user_id !== row.user_id));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[row.user_id];
        return next;
      });
      setNotice({
        tone: 'ok',
        text: `Account ${row.email || 'deleted'} was deleted. It can no longer sign in.`,
      });
      void loadAudit();
    } catch (error) {
      setNotice({ tone: 'error', text: adminErrorMessage(error) });
    } finally {
      setDeletingId('');
    }
  };

  const auditBusy = loading || refreshing || auditLoading;

  return (
    <div className="adm-page">
      <header className="adm-hero">
        <div className="adm-hero-copy">
          <span className="adm-eyebrow">
            <span className="adm-eyebrow-dot" aria-hidden="true" />
            Administration · Users &amp; access
          </span>
          <h1>Users &amp; access</h1>
          <p>
            Add or remove accounts, choose who can edit, grant administrator rights,
            and review every override in the audit log. Only administrators can open
            this page.
          </p>
        </div>
        {role === 'admin' && (
          <div className="adm-hero-actions">
            <button
              type="button"
              className="adm-btn adm-btn--ghost"
              onClick={refreshAll}
              disabled={auditBusy}
            >
              <InvIcon name="refresh" className={refreshing ? 'adm-spin' : ''} />
              Refresh
            </button>
          </div>
        )}
      </header>

      {notice && (
        <div
          className={`adm-notice adm-notice--${notice.tone}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          <InvIcon name={notice.tone === 'ok' ? 'check' : 'alert'} />
          <span>{notice.text}</span>
          <button
            type="button"
            className="adm-notice-close"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
          >
            <InvIcon name="close" />
          </button>
        </div>
      )}

      {role !== 'admin' ? (
        <section className="adm-card adm-state" role="alert">
          <span className="adm-state-ico">
            <InvIcon name="lock" />
          </span>
          <h2>Administrator access required</h2>
          <p>
            Only an administrator can view or change users &amp; access. Ask an
            administrator to promote this account if it needs this page.
          </p>
        </section>
      ) : loading && rows.length === 0 ? (
        <div className="adm-card adm-state" role="status" aria-live="polite">
          <span className="adm-spinner" aria-hidden="true" />
          <h2>Loading accounts…</h2>
          <p>Reading the access list from Supabase.</p>
        </div>
      ) : loadError && rows.length === 0 ? (
        <div className="adm-card adm-state" role="alert">
          <span className="adm-state-ico">
            <InvIcon name="alert" />
          </span>
          <h2>Could not load users</h2>
          <p>{loadError}</p>
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            onClick={() => void load()}
          >
            <InvIcon name="refresh" />
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="adm-tabs" role="tablist" aria-label="Administration sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'access'}
              className={`adm-tab${tab === 'access' ? ' is-active' : ''}`}
              onClick={() => setTab('access')}
            >
              <InvIcon name="users" />
              Team access
              <b>{summary.total}</b>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'audit'}
              className={`adm-tab${tab === 'audit' ? ' is-active' : ''}`}
              onClick={() => setTab('audit')}
            >
              <InvIcon name="history" />
              Audit log
              {auditFetched && <b>{audit.length}</b>}
            </button>
          </div>

          {tab === 'audit' ? (
            <section className="adm-card" aria-labelledby="adm-audit-title">
              <div className="adm-toolbar">
                <div>
                  <h2 id="adm-audit-title">Audit log</h2>
                  <p>
                    Every administrator override and access change, newest first.
                    Entries come from database triggers and cannot be edited or
                    deleted from the app.
                  </p>
                </div>
                <div className="adm-search">
                  <InvIcon name="search" />
                  <input
                    type="search"
                    value={auditQuery}
                    onChange={(e) => setAuditQuery(e.target.value)}
                    placeholder="Search actor, action or summary…"
                    aria-label="Search the audit log"
                    autoComplete="off"
                  />
                  {auditQuery && (
                    <button
                      type="button"
                      className="adm-search-clear"
                      onClick={() => setAuditQuery('')}
                      aria-label="Clear audit search"
                    >
                      <InvIcon name="close" />
                    </button>
                  )}
                </div>
              </div>

              <div className="adm-audit-filters" role="group" aria-label="Filter audit entries">
                {AUDIT_FILTERS.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    className={`adm-audit-chip${
                      auditFilter === filter.value ? ' is-active' : ''
                    }`}
                    aria-pressed={auditFilter === filter.value}
                    onClick={() => setAuditFilter(filter.value)}
                  >
                    {filter.label}
                    <b>{auditCounts[filter.value]}</b>
                  </button>
                ))}
              </div>

              {auditError && audit.length > 0 && (
                <div className="adm-notice adm-notice--error" role="alert">
                  <InvIcon name="alert" />
                  <span>{auditError}</span>
                  <button
                    type="button"
                    className="adm-notice-close"
                    onClick={() => void loadAudit()}
                    aria-label="Retry audit refresh"
                  >
                    <InvIcon name="refresh" />
                  </button>
                </div>
              )}

              {(auditLoading || !auditFetched) && audit.length === 0 ? (
                <div className="adm-state adm-state--inline" role="status" aria-live="polite">
                  <span className="adm-spinner" aria-hidden="true" />
                  <h2>Loading audit log…</h2>
                  <p>Reading the latest overrides and access changes.</p>
                </div>
              ) : auditError && audit.length === 0 ? (
                <div className="adm-state adm-state--inline" role="alert">
                  <span className="adm-state-ico">
                    <InvIcon name="alert" />
                  </span>
                  <h2>Could not load the audit log</h2>
                  <p>{auditError}</p>
                  <button
                    type="button"
                    className="adm-btn adm-btn--primary"
                    onClick={() => void loadAudit()}
                  >
                    <InvIcon name="refresh" />
                    Try again
                  </button>
                </div>
              ) : visibleAudit.length === 0 ? (
                <div className="adm-empty">
                  <span className="adm-state-ico">
                    <InvIcon name="history" />
                  </span>
                  <h3>{audit.length === 0 ? 'No audit entries yet' : 'No entries match'}</h3>
                  <p>
                    {audit.length === 0
                      ? 'Administrator overrides, batch corrections and access changes will appear here.'
                      : 'Try a different search or category.'}
                  </p>
                  {audit.length > 0 && (
                    <button
                      type="button"
                      className="adm-btn adm-btn--ghost"
                      onClick={() => {
                        setAuditQuery('');
                        setAuditFilter('all');
                      }}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <ol className="adm-audit-list">
                  {visibleAudit.map((entry) => {
                    const meta = auditActionMeta(entry.action);
                    const lines = auditChangeLines(entry.action, entry.details);
                    return (
                      <li key={entry.id} className="adm-audit-item">
                        <div className="adm-audit-top">
                          <span className={`adm-audit-badge adm-audit-badge--${meta.tone}`}>
                            {meta.label}
                          </span>
                          <time className="adm-audit-time" dateTime={entry.created_at}>
                            {auditTime(entry.created_at)}
                          </time>
                        </div>
                        <p className="adm-audit-summary" dir="auto">
                          {entry.summary}
                        </p>
                        <div className="adm-audit-actor">
                          <span className="adm-avatar adm-avatar--sm" aria-hidden="true">
                            {(entry.actor_email || '?').slice(0, 1).toUpperCase()}
                          </span>
                          <span dir="auto">{entry.actor_email || 'System'}</span>
                        </div>
                        {lines.length > 0 && (
                          <ul className="adm-audit-changes">
                            {lines.map((line, index) => (
                              <li key={`${entry.id}-${index}`}>
                                <span className="adm-audit-field">{line.label}</span>
                                {line.after !== undefined ? (
                                  <span className="adm-audit-diff">
                                    <em dir="auto">{line.before}</em>
                                    <span aria-hidden="true"> → </span>
                                    <strong dir="auto">{line.after}</strong>
                                  </span>
                                ) : (
                                  <b dir="auto">{line.before}</b>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          ) : (
            <>
              <section className="adm-kpis" aria-label="Access summary">
                <div className="adm-kpi adm-kpi--teal">
                  <span className="adm-kpi-label">Accounts</span>
                  <span className="adm-kpi-value">{summary.total}</span>
                  <span className="adm-kpi-hint">
                    {summary.active} active · {summary.pending} pending
                  </span>
                </div>
                <div className="adm-kpi adm-kpi--amber">
                  <span className="adm-kpi-label">Administrators</span>
                  <span className="adm-kpi-value">{summary.admins}</span>
                  <span className="adm-kpi-hint">Full access + users &amp; stock corrections</span>
                </div>
                <div className="adm-kpi adm-kpi--blue">
                  <span className="adm-kpi-label">Editors</span>
                  <span className="adm-kpi-value">
                    {rows.filter((r) => r.role === 'editor').length}
                  </span>
                  <span className="adm-kpi-hint">Can edit factory data</span>
                </div>
                <div className="adm-kpi adm-kpi--rose">
                  <span className="adm-kpi-label">Timesheet enabled</span>
                  <span className="adm-kpi-value">{summary.ts}</span>
                  <span className="adm-kpi-hint">Personal timesheet module</span>
                </div>
              </section>

              <section className="adm-card" aria-labelledby="adm-team-title">
                <div className="adm-toolbar">
                  <div>
                    <h2 id="adm-team-title">Team access</h2>
                    <p>
                      Changes apply immediately on the database. You cannot change or
                      delete your own account here, and the last administrator cannot
                      be removed. Page access is set per account from the Pages column.
                    </p>
                  </div>
                  <div className="adm-toolbar-actions">
                    <button
                      type="button"
                      className="adm-btn adm-btn--primary adm-btn--sm"
                      onClick={openAddUser}
                    >
                      <InvIcon name="plus" />
                      Add user
                    </button>
                    <div className="adm-search">
                      <InvIcon name="search" />
                      <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search e-mail or role…"
                        aria-label="Search accounts"
                        autoComplete="off"
                      />
                      {query && (
                        <button
                          type="button"
                          className="adm-search-clear"
                          onClick={() => setQuery('')}
                          aria-label="Clear search"
                        >
                          <InvIcon name="close" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {visibleRows.length === 0 ? (
                  <div className="adm-empty">
                    <span className="adm-state-ico">
                      <InvIcon name="users" />
                    </span>
                    <h3>{rows.length === 0 ? 'No accounts yet' : 'No accounts match'}</h3>
                    <p>
                      {rows.length === 0
                        ? 'Use Add user to create the first sign-in account.'
                        : 'Try a different e-mail or role.'}
                    </p>
                    {rows.length > 0 && (
                      <button
                        type="button"
                        className="adm-btn adm-btn--ghost"
                        onClick={() => setQuery('')}
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                      <th scope="col">Account</th>
                      <th scope="col">Role</th>
                      <th scope="col">Timesheet</th>
                      <th scope="col">Pages</th>
                      <th scope="col" className="adm-actions">
                            <span className="adm-sr">Actions</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRows.map((row) => {
                          const draft =
                            drafts[row.user_id] ?? {
                              role: row.role,
                              timesheet: row.timesheet,
                            };
                          const self = row.user_id === selfId;
                          const dirty =
                            draft.role !== row.role || draft.timesheet !== row.timesheet;
                          const saving = savingId === row.user_id;
                          const deleting = deletingId === row.user_id;
                          const armed = pendingDeleteId === row.user_id;
                          const draftMeta = ROLE_META[draft.role];
                          return (
                            <tr key={row.user_id} className={self ? 'is-self' : undefined}>
                              <td>
                                <div className="adm-user">
                                  <span className="adm-avatar" aria-hidden="true">
                                    {(row.email || '?').slice(0, 1).toUpperCase()}
                                  </span>
                                  <div className="adm-user-text">
                                    <b dir="auto">{row.email || '—'}</b>
                                    <span>{self ? 'You' : draftMeta.description}</span>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <select
                                  className="adm-select"
                                  value={draft.role}
                                  disabled={self || saving || deleting}
                                  onChange={(e) =>
                                    setDraft(row.user_id, {
                                      role: normalizeStoredRole(e.target.value),
                                    })
                                  }
                                  aria-label={`Role for ${row.email || 'account'}`}
                                >
                                  {STORED_ROLES.map((stored) => (
                                    <option key={stored} value={stored}>
                                      {ROLE_META[stored].label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td>
                                <label className={`adm-check${self ? ' is-disabled' : ''}`}>
                                  <input
                                    type="checkbox"
                                    checked={draft.timesheet}
                                    disabled={self || saving || deleting}
                                    onChange={(e) =>
                                      setDraft(row.user_id, {
                                        timesheet: e.target.checked,
                                      })
                                    }
                                    aria-label={`Timesheet access for ${row.email || 'account'}`}
                                  />
                                  <span>{draft.timesheet ? 'Enabled' : 'Disabled'}</span>
                                </label>
                              </td>
                              <td className="adm-pages-cell">
                                {self || row.role === 'admin' ? (
                                  <span
                                    className="adm-pages-all"
                                    title="Administrators always have access to every page"
                                  >
                                    All pages
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    className={`adm-pages-btn${
                                      normalizePages(row.pages).length === 0 ? ' is-empty' : ''
                                    }`}
                                    onClick={() => {
                                      setPendingDeleteId('');
                                      setNotice(null);
                                      setPagesFor(row);
                                    }}
                                    disabled={saving || deleting}
                                    aria-label={`Page access for ${row.email || 'account'}`}
                                  >
                                    <InvIcon name="layers" />
                                    {pageAccessLabel(row.pages)}
                                  </button>
                                )}
                              </td>
                              <td className="adm-actions">
                                <div className="adm-row-actions">
                                  <button
                                    type="button"
                                    className="adm-btn adm-btn--primary adm-btn--sm"
                                    disabled={self || saving || deleting || !dirty || !!savingId}
                                    onClick={() => void save(row)}
                                  >
                                    {saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}
                                  </button>
                                  {!self && (
                                    <button
                                      type="button"
                                      className={`adm-btn adm-btn--danger adm-btn--sm${
                                        armed ? ' is-armed' : ''
                                      }`}
                                      disabled={saving || deleting || !!deletingId}
                                      onClick={() => void handleDelete(row)}
                                      aria-label={`Delete user ${row.email || 'account'}`}
                                    >
                                      <InvIcon name={armed ? 'alert' : 'close'} />
                                      {deleting
                                        ? 'Deleting…'
                                        : armed
                                          ? 'Confirm delete'
                                          : 'Delete'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="adm-card adm-guide" aria-labelledby="adm-guide-title">
                <h2 id="adm-guide-title">What each role can do</h2>
                <div className="adm-role-grid">
                  {STORED_ROLES.map((stored) => (
                    <div
                      key={stored}
                      className={`adm-role-card adm-role-card--${ROLE_META[stored].tone}`}
                    >
                      <span className="adm-role-tag">{ROLE_META[stored].label}</span>
                      <p>{ROLE_META[stored].description}</p>
                      {stored === 'admin' && (
                        <small>
                          Also: add or delete accounts, edit or delete stock movements
                          (the batch balance is recalculated from the ledger and cannot
                          go negative), correct a batch&apos;s item, warehouse or batch
                          number, and review the audit log.
                        </small>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </>
      )}

      {addOpen && role === 'admin' && (
        <AddUserDialog onClose={() => setAddOpen(false)} onCreated={handleCreated} />
      )}
      {pagesFor && role === 'admin' && (
        <PagesDialog
          user={pagesFor}
          onClose={() => setPagesFor(null)}
          onSaved={handlePagesSaved}
        />
      )}
    </div>
  );
};
