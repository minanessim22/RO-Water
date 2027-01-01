import React, { useMemo } from 'react';
import { useApp } from '../../store/AppContext.tsx';
import { dateISO } from '../../domain/tz.ts';
import { DEPARTMENTS, FORMS } from '../../domain/formRegistry.ts';
import { roleAccessLabel } from '../../domain/roles.ts';
import './home.css';

type IconName =
  | 'water'
  | 'inventory'
  | 'production'
  | 'analysis'
  | 'forms'
  | 'timesheet'
  | 'calendar'
  | 'arrow'
  | 'user'
  | 'check'
  | 'lock'
  | 'hub';

const ICONS: Record<IconName, React.ReactNode> = {
  water: (
    <>
      <path d="M12 3.2c3.1 4.1 5.7 7.1 5.7 10.4a5.7 5.7 0 0 1-11.4 0C6.3 10.3 8.9 7.3 12 3.2Z" />
      <path d="M9.2 13.9a2.9 2.9 0 0 0 2.9 2.9" />
    </>
  ),
  inventory: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </>
  ),
  production: (
    <>
      <path d="M3 20V9.5l5 3V9.5l5 3V9.5l5 3V4h3v16H3Z" />
      <path d="M7.5 20v-3.7M12.5 20v-3.7M17.5 20v-3.7" />
    </>
  ),
  analysis: (
    <>
      <path d="M4 19.5V4.5M4 19.5h16" />
      <path d="M8 15.5v-3.2M12 15.5V7.5M16 15.5V9.8M19.5 15.5V5.5" />
    </>
  ),
  forms: (
    <>
      <path d="M7 3.5h7l3 3v14H7z" />
      <path d="M14 3.5v3h3M9.8 11h4.6M9.8 14h4.6M9.8 17h3" />
    </>
  ),
  timesheet: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.5V12l3 1.8" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3.5v3M16 3.5v3M3.5 10h17" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5" />
    </>
  ),
  check: <path d="m5 12.5 4.2 4.2L19 7" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  hub: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" />
    </>
  ),
};

const HomeIcon: React.FC<{ name: IconName; className?: string }> = ({ name, className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {ICONS[name]}
  </svg>
);

function friendlyName(name: string): string {
  const cleaned = (name || '').replace(/[._-]+/g, ' ').trim();
  if (!cleaned) return 'there';
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Factory operations hub — the landing page after sign-in. Each card mirrors
 * an existing workspace and calls the same `setView` navigator; the Timesheet
 * card is shown but locked when the account has no timesheet access.
 */
export const HomeView: React.FC = () => {
  const {
    userName,
    role,
    hasTs,
    canWrite,
    canAccessPage,
    items,
    setView,
    openHistoryModal,
    openExcelModal,
    openLimitsModal,
  } = useApp();

  const today = dateISO(Date.now());
  const todayEntries = useMemo(
    () => items.reduce((count, item) => (dateISO(item.ts) === today ? count + 1 : count), 0),
    [items, today]
  );

  const dateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Cairo',
      }).format(new Date()),
    []
  );

  const canWater = canAccessPage('water');
  const canInventory = canAccessPage('inventory');
  const canProduction = canAccessPage('production');
  const canAnalysis = canAccessPage('analysis');
  const canForms = canAccessPage('forms');
  const canTimesheet = canAccessPage('timesheet');
  const workspaceCount = [
    canWater,
    canInventory,
    canProduction,
    canAnalysis,
    canForms,
    canTimesheet,
  ].filter(Boolean).length;
  const showQuickActions = canWater || role === 'admin';
  const accessLabel = roleAccessLabel(role);
  const waterMeta =
    todayEntries === 0
      ? 'No entries yet today'
      : `${todayEntries} ${todayEntries === 1 ? 'entry' : 'entries'} today`;

  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <span className="home-eyebrow">
            <span className="home-eyebrow-dot" aria-hidden="true" />
            Factory operations hub
          </span>
          <h1 id="home-title">
            Welcome back, <span>{friendlyName(userName)}</span>.
          </h1>
          <p className="home-hero-lead">
            One calm place to run the water station, trace inventory and daily production,
            review performance, and keep every factory document moving.
          </p>

          {(canWater || canProduction) && (
            <div className="home-hero-actions">
              {canWater && (
                <button type="button" className="home-cta" onClick={() => setView('main')}>
                  <HomeIcon name="water" />
                  Open Water Station
                  <HomeIcon name="arrow" className="home-cta-arrow" />
                </button>
              )}
              {canProduction && (
                <button
                  type="button"
                  className="home-cta home-cta--ghost"
                  onClick={() => setView('prod')}
                >
                  <HomeIcon name="production" />
                  Daily Production
                </button>
              )}
            </div>
          )}

          <div className="home-hero-meta">
            <span className="home-meta-pill">
              <HomeIcon name="calendar" />
              {dateLabel}
            </span>
            <span className="home-meta-pill">
              <HomeIcon name="user" />
              {accessLabel}
            </span>
            <span className="home-meta-pill">
              <HomeIcon name="check" />
              Offline-ready
            </span>
          </div>
        </div>

        <div className="home-hero-art" aria-hidden="true">
          <span className="home-art-glow" />
          <span className="home-art-ring home-art-ring--outer" />
          <span className="home-art-ring home-art-ring--mid" />
          <span className="home-art-ring home-art-ring--inner" />
          <span className="home-art-core">
            <HomeIcon name="water" />
          </span>
          <span className="home-art-chip home-art-chip--top">
            <span className="home-art-pulse" />
            Factory OS
          </span>
          <span className="home-art-chip home-art-chip--bottom">
            <HomeIcon name="hub" />
            {workspaceCount === 1 ? '1 workspace' : `${workspaceCount} workspaces`}
          </span>
        </div>
      </section>

      <section className="home-modules" aria-labelledby="home-modules-title">
        <div className="home-section-head">
          <div>
            <span className="home-kicker">Workspaces</span>
            <h2 id="home-modules-title">Everything your factory runs on</h2>
          </div>
          <span className="home-section-note">
            {workspaceCount === 6
              ? 'Six workspaces · one connected factory'
              : `${workspaceCount} of 6 workspaces · one connected factory`}
          </span>
        </div>

        <div className="home-grid">
          {canWater && (
          <button
            type="button"
            className="home-card home-card--water home-card--featured"
            onClick={() => setView('main')}
          >
            <span className="home-card-top">
              <span className="home-card-ico">
                <HomeIcon name="water" />
              </span>
              <span className="home-card-open">
                <HomeIcon name="arrow" />
              </span>
            </span>
            <span className="home-card-kicker">Operations</span>
            <span className="home-card-title">Water Station</span>
            <span className="home-card-desc">
              Monitor tanks, log transfers, and keep every shift measurement in one
              clear timeline.
            </span>
            <span className="home-card-meta">
              <span className="home-card-meta-dot" />
              {waterMeta}
            </span>
          </button>
          )}

          {canInventory && (
          <button
            type="button"
            className="home-card home-card--inventory home-card--featured"
            onClick={() => setView('inventory')}
          >
            <span className="home-card-top">
              <span className="home-card-ico">
                <HomeIcon name="inventory" />
              </span>
              <span className="home-card-open">
                <HomeIcon name="arrow" />
              </span>
            </span>
            <span className="home-card-kicker">Inventory</span>
            <span className="home-card-title">Inventory &amp; Traceability</span>
            <span className="home-card-desc">
              Batch stock, an immutable movement ledger, master data — and a full
              trace for every lot from first receipt to latest issue.
            </span>
            <span className="home-card-meta">
              <span className="home-card-meta-dot" />
              Batches · movements · traceability
            </span>
          </button>
          )}

          {canProduction && (
          <button
            type="button"
            className="home-card home-card--production"
            onClick={() => setView('prod')}
          >
            <span className="home-card-top">
              <span className="home-card-ico">
                <HomeIcon name="production" />
              </span>
              <span className="home-card-open">
                <HomeIcon name="arrow" />
              </span>
            </span>
            <span className="home-card-kicker">Production</span>
            <span className="home-card-title">Daily Production</span>
            <span className="home-card-desc">
              Record cartons, litres, and final-tank balance — with water waste
              calculated for you.
            </span>
            <span className="home-card-meta">
              <span className="home-card-meta-dot" />
              Cartons · litres · waste
            </span>
          </button>
          )}

          {canAnalysis && (
          <button
            type="button"
            className="home-card home-card--analysis"
            onClick={() => setView('stats')}
          >
            <span className="home-card-top">
              <span className="home-card-ico">
                <HomeIcon name="analysis" />
              </span>
              <span className="home-card-open">
                <HomeIcon name="arrow" />
              </span>
            </span>
            <span className="home-card-kicker">Insights</span>
            <span className="home-card-title">Analysis</span>
            <span className="home-card-desc">
              Follow performance, transfer time, TDS health, and waste trends across
              any date range.
            </span>
            <span className="home-card-meta">
              <span className="home-card-meta-dot" />
              7D · 14D · 30D · ALL
            </span>
          </button>
          )}

          {canForms && (
          <button
            type="button"
            className="home-card home-card--forms"
            onClick={() => setView('forms')}
          >
            <span className="home-card-top">
              <span className="home-card-ico">
                <HomeIcon name="forms" />
              </span>
              <span className="home-card-open">
                <HomeIcon name="arrow" />
              </span>
            </span>
            <span className="home-card-kicker">Documents</span>
            <span className="home-card-title">Forms &amp; Documents</span>
            <span className="home-card-desc">
              Open the complete Arabic document cycle — every department and every
              form in one place.
            </span>
            <span className="home-card-meta">
              <span className="home-card-meta-dot" />
              {FORMS.length} forms · {DEPARTMENTS.length} departments
            </span>
          </button>
          )}

          {canTimesheet && (
          <button
            type="button"
            className="home-card home-card--timesheet"
            onClick={() => setView('time')}
            disabled={!hasTs}
            title={hasTs ? undefined : 'Timesheet is not enabled for this account'}
          >
            <span className="home-card-top">
              <span className="home-card-ico">
                <HomeIcon name={hasTs ? 'timesheet' : 'lock'} />
              </span>
              <span className="home-card-open">
                <HomeIcon name={hasTs ? 'arrow' : 'lock'} />
              </span>
            </span>
            <span className="home-card-kicker">Workforce</span>
            <span className="home-card-title">My Timesheet</span>
            <span className="home-card-desc">
              Track your check-in, check-out, shift schedule, and overtime in one
              simple monthly view.
            </span>
            <span className="home-card-meta">
              <span className="home-card-meta-dot" />
              {hasTs ? 'Attendance & overtime' : 'Not enabled for this account'}
            </span>
          </button>
          )}

          {workspaceCount === 0 && (
            <div className="home-no-access">
              <b>No pages are enabled for your account yet.</b>
              <span>Contact an administrator to request access to the pages you need.</span>
            </div>
          )}
        </div>
      </section>

      {showQuickActions && (
        <section className="home-quick" aria-labelledby="home-quick-title">
          <div className="home-quick-head">
            <h2 id="home-quick-title">Quick actions</h2>
            <span>Shortcuts to the tools you use most</span>
          </div>
          <div className="home-quick-list">
            {canWater && (
              <button type="button" className="home-quick-btn" onClick={() => setView('samp')}>
                <span className="home-quick-emoji" aria-hidden="true">💧</span>
                Line sample
              </button>
            )}
            {canWater && canWrite && (
              <button type="button" className="home-quick-btn" onClick={() => setView('calc')}>
                <span className="home-quick-emoji" aria-hidden="true">🧮</span>
                Blend calculator
              </button>
            )}
            {canWater && (
              <button type="button" className="home-quick-btn" onClick={openHistoryModal}>
                <span className="home-quick-emoji" aria-hidden="true">🕒</span>
                History
              </button>
            )}
            {canWater && (
              <button type="button" className="home-quick-btn" onClick={openExcelModal}>
                <span className="home-quick-emoji" aria-hidden="true">⬇</span>
                Export Excel
              </button>
            )}
            {canWater && canWrite && (
              <button type="button" className="home-quick-btn" onClick={openLimitsModal}>
                <span className="home-quick-emoji" aria-hidden="true">⚙️</span>
                TDS limits
              </button>
            )}
            {role === 'admin' && (
              <button type="button" className="home-quick-btn" onClick={() => setView('admin')}>
                <span className="home-quick-emoji" aria-hidden="true">🛡️</span>
                Users &amp; access
              </button>
            )}
          </div>
        </section>
      )}

      <p className="home-foot">Panorama Factory Station · Operations Hub</p>
    </div>
  );
};
