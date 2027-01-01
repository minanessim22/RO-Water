import React, { useEffect, useState } from 'react';
import { useApp } from './store/AppContext.tsx';
import { Header } from './components/Header.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { StatusGrid } from './components/StatusGrid.tsx';
import { EntryForm } from './components/EntryForm.tsx';
import { LogList } from './components/LogList.tsx';

// Modals
import { ConfirmModal } from './components/modals/ConfirmModal.tsx';
import { HistoryModal } from './components/modals/HistoryModal.tsx';
import { LimitsModal } from './components/modals/LimitsModal.tsx';
import { ExcelModal } from './components/modals/ExcelModal.tsx';

// Views
import { LoginView } from './components/views/LoginView.tsx';
import { BlendCalcView } from './components/views/BlendCalcView.tsx';
import { LineSampleView } from './components/views/LineSampleView.tsx';
import { TimesheetView } from './components/views/TimesheetView.tsx';
import { AnalyticsView } from './components/views/AnalyticsView.tsx';
import { ProductionView } from './components/views/ProductionView.tsx';
import { HomeView } from './components/views/HomeView.tsx';
import { FormsView } from './components/forms/FormsView.tsx';
import { InventoryView } from './components/inventory/InventoryView.tsx';
import { TracePage } from './components/trace/TracePage.tsx';
import { AdminView } from './components/admin/AdminView.tsx';

import { dlabel } from './domain/tz.ts';

export const AppContent: React.FC = () => {
  const {
    session,
    loginRequired,
    isBooting,
    currentView,
    setView,
    formsEpoch,
    selectedDay,
    connStatus,
    isOnline,
    openHistoryModal,
    openExcelModal,
    items,
  } = useApp();

  const [navOpen, setNavOpen] = useState(false);
  // Scanned label links (/?trace=<public_code>) render the dedicated trace
  // page instead of the normal app shell, Home or the login gate.
  const [traceCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('trace');
  });
  // The rail belongs to the Water Station workspace only. Home is a
  // sidebar-free launcher, and the other top-level modules use the Home
  // return control in the top bar instead of repeating their menus here.
  const hasSidebar =
    !!session &&
    !loginRequired &&
    (currentView === 'main' || currentView === 'samp' || currentView === 'calc');

  const closeNav = () => {
    setNavOpen(false);
    document.getElementById('navToggle')?.focus();
  };

  useEffect(() => {
    if (!hasSidebar) setNavOpen(false);
  }, [hasSidebar]);

  // QR label deep link: /?batch=<id> opens the Inventory workspace after
  // sign-in. InventoryView consumes the parameter and selects the batch.
  useEffect(() => {
    if (isBooting || !session || loginRequired || currentView !== 'home') return;
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).has('batch')) setView('inventory');
  }, [isBooting, session, loginRequired, currentView, setView]);

  // Scroll reveal observer matching app.js
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('IntersectionObserver' in window)) {
      document
        .querySelectorAll('.reveal-on-scroll:not(.is-revealed)')
        .forEach((el) => el.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -20px 0px' }
    );

    const targets = document.querySelectorAll(
      '.reveal-on-scroll:not(.is-revealed)'
    );
    targets.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [currentView, selectedDay, items, session, isBooting]);

  if (traceCode !== null) {
    return <TracePage code={traceCode} />;
  }

  return (
    <div className="shell">
      {hasSidebar && <Sidebar open={navOpen} onClose={closeNav} />}

      <div className="shell-main">
        <Header
          navOpen={navOpen}
          onToggleNav={() => setNavOpen((v) => !v)}
          showNav={hasSidebar}
        />

        <main id="mainContent">
        {isBooting ? (
          <div
            id="boot"
            className="skeleton-wrap"
            aria-busy="true"
            aria-live="polite"
            aria-label="Loading plant log..."
          >
            <div className="card skeleton-card">
              <div className="sk-grid">
                <div className="sk-tile">
                  <div className="sk-bar sk-w40" />
                  <div className="sk-bar sk-w70 sk-hlg" />
                </div>
                <div className="sk-tile">
                  <div className="sk-bar sk-w40" />
                  <div className="sk-bar sk-w70 sk-hlg" />
                </div>
                <div className="sk-tile">
                  <div className="sk-bar sk-w40" />
                  <div className="sk-bar sk-w70 sk-hlg" />
                </div>
                <div className="sk-tile">
                  <div className="sk-bar sk-w40" />
                  <div className="sk-bar sk-w70 sk-hlg" />
                </div>
              </div>
            </div>
            <div className="card skeleton-card">
              <div
                className="sk-bar sk-w30 sk-hmd"
                style={{ marginBottom: '1rem' }}
              />
              <div className="sk-tanks">
                <div className="sk-tank-col">
                  <div className="sk-tank-box" />
                  <div className="sk-bar sk-w60" />
                </div>
                <div className="sk-tank-col">
                  <div className="sk-tank-box" />
                  <div className="sk-bar sk-w60" />
                </div>
                <div className="sk-tank-col">
                  <div className="sk-tank-box" />
                  <div className="sk-bar sk-w60" />
                </div>
                <div className="sk-tank-col">
                  <div className="sk-tank-box" />
                  <div className="sk-bar sk-w60" />
                </div>
              </div>
            </div>
            <div className="card skeleton-card">
              <div
                className="sk-bar sk-w50 sk-hmd"
                style={{ marginBottom: '1rem' }}
              />
              <div className="sk-bar sk-w100" style={{ height: '120px' }} />
            </div>
          </div>
        ) : !session || loginRequired ? (
          <LoginView />
        ) : (
          <div id="appView">
            <div
              className={`view-topbar${currentView === 'home' ? ' view-topbar--home' : ''}${hasSidebar ? ' view-topbar--with-sidebar' : ''}`}
            >
              {currentView !== 'home' ? (
                <button
                  type="button"
                  id="homeReturnBtn"
                  className="home-return-btn"
                  onClick={() => setView('home')}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M4 11.2 12 4l8 7.2V20a1 1 0 0 1-1 1h-4.5v-5.8h-5V21H5a1 1 0 0 1-1-1v-8.8Z" />
                  </svg>
                  Home
                </button>
              ) : (
                <span className="view-topbar-spacer" />
              )}
              {!hasSidebar && (
                <div className="view-topbar-theme">
                  <ThemeToggle compact />
                </div>
              )}
            </div>

            <div className="sub">
              <span
                className={`dot${isOnline ? ' live' : ' err'}`}
                id="dot"
                role="img"
                aria-label={isOnline ? 'Online' : 'Offline'}
              />
              <span id="conn">{connStatus}</span>
            </div>

            {currentView === 'home' && <HomeView />}

            {currentView === 'main' && (
              <div id="mainView">
                <div className="colA">
                  <StatusGrid />
                  <div className="card reveal-on-scroll">
                    <div className="hrow">
                      <div className="hl">
                        <small className="msg tight">Showing</small>
                        <b id="histLabel">
                          {selectedDay === 'all'
                            ? 'All days'
                            : dlabel(selectedDay)}
                        </b>
                      </div>
                      <span className="btns">
                        <button
                          type="button"
                          className="sec"
                          id="histBtn"
                          onClick={openHistoryModal}
                        >
                          🕒 History
                        </button>
                        <button
                          type="button"
                          className="sec"
                          id="xlBtn"
                          onClick={openExcelModal}
                        >
                          ⬇ Excel
                        </button>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="colB">
                  <EntryForm />
                  <LogList />
                  <div className="foot">
                    محطة مصنع بانوراما · Panorama Factory Station
                  </div>
                </div>
              </div>
            )}

            {currentView === 'calc' && <BlendCalcView />}
            {currentView === 'samp' && <LineSampleView />}
            {currentView === 'time' && <TimesheetView />}
            {currentView === 'stats' && <AnalyticsView />}
            {currentView === 'prod' && <ProductionView />}
            {currentView === 'forms' && <FormsView key={formsEpoch} />}
            {currentView === 'inventory' && <InventoryView />}
            {currentView === 'admin' && <AdminView />}
          </div>
        )}
        </main>
      </div>

      {/* Modals */}
      <ConfirmModal />
      <HistoryModal />
      <LimitsModal />
      <ExcelModal />
    </div>
  );
};

export const App: React.FC = () => {
  return <AppContent />;
};
