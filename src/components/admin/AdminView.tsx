import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { userIdFromSession } from '../../domain/jwt.ts';
import {
  ROLE_META,
  STORED_ROLES,
  normalizeStoredRole,
  type StoredRole,
} from '../../domain/roles.ts';
import { listUserAccess, updateUserAccess } from '../../api/adminUsers.ts';
import type { UserAccess } from '../../api/adminUsers.ts';
import { InvIcon } from '../inventory/icons.tsx';
import './admin.css';

interface RoleDraft {
  role: StoredRole;
  timesheet: boolean;
}

function adminErrorMessage(error: unknown): string {
  const e = error as { status?: number; net?: boolean; message?: string } | null;
  const raw = String(e?.message ?? '');
  if (raw.includes('LAST_ADMIN_REQUIRED')) {
    return 'You cannot remove the last administrator. Promote another account first.';
  }
  if (raw.includes('access_update_failed')) {
    return 'Only administrators can change user access.';
  }
  if (e?.net) return 'No internet connection. Try again once you are online.';
  if (e?.status === 401 || e?.status === 403 || /permission|row-level/i.test(raw)) {
    return 'Only administrators can change user access.';
  }
  return 'Could not load or update user access. Please try again.';
}

/**
 * Admin-only "Users & access" workspace. Lists every account (e-mail, role,
 * timesheet flag) and lets an administrator approve pending accounts, choose
 * Viewer/Editor/Administrator, and enable/disable Timesheet access. Your own
 * row is read-only here so you cannot accidentally lock yourself out; the
 * database also refuses to remove the last administrator.
 */
export const AdminView: React.FC = () => {
  const { role, session } = useApp();
  const selfId = session ? userIdFromSession(session) : '';

  const [rows, setRows] = useState<UserAccess[]>([]);
  const [drafts, setDrafts] = useState<Record<string, RoleDraft>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [savingId, setSavingId] = useState('');
  const [query, setQuery] = useState('');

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

  useEffect(() => {
    if (role === 'admin') void load();
    else setLoading(false);
  }, [role, load]);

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

  const setDraft = (userId: string, patch: Partial<RoleDraft>) => {
    setDrafts((prev) => {
      const row = rows.find((r) => r.user_id === userId);
      if (!row) return prev;
      const current = prev[userId] ?? { role: row.role, timesheet: row.timesheet };
      return { ...prev, [userId]: { ...current, ...patch } };
    });
    setNotice(null);
  };

  const save = async (row: UserAccess) => {
    if (row.user_id === selfId) return;
    const draft = drafts[row.user_id] ?? { role: row.role, timesheet: row.timesheet };
    if (draft.role === row.role && draft.timesheet === row.timesheet) return;
    setSavingId(row.user_id);
    setNotice(null);
    try {
      const updated = await updateUserAccess(row.user_id, draft.role, draft.timesheet);
      setRows((prev) =>
        prev.map((r) => (r.user_id === updated.user_id ? updated : r))
      );
      setDrafts((prev) => ({
        ...prev,
        [updated.user_id]: { role: updated.role, timesheet: updated.timesheet },
      }));
      setNotice({
        tone: 'ok',
        text: `Access updated for ${row.email || 'this account'} — ${ROLE_META[updated.role].label}.`,
      });
    } catch (error) {
      setNotice({ tone: 'error', text: adminErrorMessage(error) });
    } finally {
      setSavingId('');
    }
  };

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
            Approve accounts, choose who can edit, and grant administrator rights.
            Only administrators can open this page.
          </p>
        </div>
        {role === 'admin' && (
          <div className="adm-hero-actions">
            <button
              type="button"
              className="adm-btn adm-btn--ghost"
              onClick={() => void load(true)}
              disabled={loading || refreshing}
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
                  Changes apply immediately on the database. You cannot change your
                  own access here, and the last administrator cannot be removed.
                </p>
              </div>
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

            {visibleRows.length === 0 ? (
              <div className="adm-empty">
                <span className="adm-state-ico">
                  <InvIcon name="users" />
                </span>
                <h3>{rows.length === 0 ? 'No accounts yet' : 'No accounts match'}</h3>
                <p>
                  {rows.length === 0
                    ? 'Accounts appear here after people sign in once with their e-mail.'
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
                      <th scope="col" className="adm-actions">
                        <span className="adm-sr">Save</span>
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
                                <span>
                                  {self ? 'You' : draftMeta.description}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <select
                              className="adm-select"
                              value={draft.role}
                              disabled={self || saving}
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
                                disabled={self || saving}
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
                          <td className="adm-actions">
                            <button
                              type="button"
                              className="adm-btn adm-btn--primary adm-btn--sm"
                              disabled={self || saving || !dirty || !!savingId}
                              onClick={() => void save(row)}
                            >
                              {saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}
                            </button>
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
                      Also: edit or delete stock movements (the batch balance is
                      recalculated from the ledger and cannot go negative) and
                      correct a batch&apos;s item, warehouse or batch number.
                    </small>
                  )}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
