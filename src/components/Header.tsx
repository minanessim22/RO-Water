import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../store/AppContext.tsx';

export const Header: React.FC = () => {
  const {
    session,
    role,
    canWrite,
    hasTs,
    userName,
    userEmail,
    userInitials,
    setView,
    signOut,
    discardQueue,
    pendingCount,
    openHistoryModal,
    openExcelModal,
    openLimitsModal,
    activeModal,
  } = useApp();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);
  // Legacy "tap again" guard: logging out with unsynced entries warns first and
  // resets after 4 s (app.js: queue.length && !outConfirm → warn, else drop queue).
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const logoutTimerRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const avatarBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return () => {
      if (logoutTimerRef.current) window.clearTimeout(logoutTimerRef.current);
    };
  }, []);

  // Hide header on scroll (same as app.js)
  useEffect(() => {
    let lastScrollY = window.pageYOffset || 0;
    const SCROLL_DELTA = 8;

    const handleScroll = () => {
      if (isMenuOpen || activeModal !== 'none') return;
      const curY = window.pageYOffset || 0;
      if (curY <= 50) {
        setIsHeaderHidden(false);
        lastScrollY = curY;
        return;
      }
      if (curY > lastScrollY + SCROLL_DELTA) {
        setIsHeaderHidden(true);
      } else if (curY < lastScrollY - SCROLL_DELTA) {
        setIsHeaderHidden(false);
      }
      lastScrollY = curY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isMenuOpen, activeModal]);

  // Click outside to close menu
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.who-wrap')) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMenuOpen) {
        setIsMenuOpen(false);
        avatarBtnRef.current?.focus();
      }
    };

    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  // Keyboard navigation inside account menu (ArrowDown / ArrowUp)
  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!menuRef.current) return;
      const items = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement>('.menu-item:not([hidden])')
      );
      if (!items.length) return;
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      let next = e.key === 'ArrowDown' ? idx + 1 : idx - 1;
      if (next >= items.length) next = 0;
      if (next < 0) next = items.length - 1;
      items[next]?.focus();
    }
  };

  const handleLogout = (e: React.MouseEvent) => {
    e.preventDefault();
    if (pendingCount && !logoutConfirm) {
      setLogoutConfirm(true);
      if (logoutTimerRef.current) window.clearTimeout(logoutTimerRef.current);
      logoutTimerRef.current = window.setTimeout(() => {
        setLogoutConfirm(false);
        logoutTimerRef.current = null;
      }, 4000);
      return;
    }
    setLogoutConfirm(false);
    if (logoutTimerRef.current) {
      window.clearTimeout(logoutTimerRef.current);
      logoutTimerRef.current = null;
    }
    // Confirmed (or nothing queued): legacy clears the unsynced queue on logout.
    discardQueue();
    closeMenu();
    void signOut('');
  };

  const closeMenu = () => setIsMenuOpen(false);

  return (
    <header
      className={`top${isHeaderHidden ? ' top--hidden' : ''}`}
      role="banner"
      id="appHeader"
    >
      <div className="brand">
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="23" fill="rgba(255,255,255,.2)" />
          <path d="M24 9c5 7 10 12 10 18a10 10 0 0 1-20 0c0-6 5-11 10-18z" fill="#fff" />
          <path
            d="M19 28a5 5 0 0 0 5 5"
            stroke="#3B82F6"
            strokeWidth="2.4"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
        <div>
          <h1 dir="rtl">محطة مصنع بانوراما</h1>
          <div className="sub2">Panorama Factory Station · Shift Log</div>
        </div>
      </div>

      {session && (
        <div className="who-wrap" id="who">
          <button
            ref={avatarBtnRef}
            type="button"
            className="avatar-btn"
            id="avatarBtn"
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            aria-label="Account menu"
            onClick={(e) => {
              e.stopPropagation();
              setIsMenuOpen((prev) => !prev);
            }}
          >
            <span className="avatar-initials" id="avatarInitials">
              {userInitials}
            </span>
          </button>

          <div
            ref={menuRef}
            className="account-menu"
            id="accountMenu"
            role="menu"
            aria-labelledby="avatarBtn"
            hidden={!isMenuOpen}
            onKeyDown={handleMenuKeyDown}
          >
            <div className="menu-identity" role="presentation">
              <div className="menu-avatar-small" id="menuAvatarInitials">
                {userInitials}
              </div>
              <div className="menu-user-details">
                <b className="menu-user-name" id="menuName">
                  {userName}
                </b>
                <span className="menu-user-email" id="menuEmail">
                  {userEmail}
                </span>
              </div>
            </div>

            <div className="menu-badge-row" role="presentation">
              <span className="badge" id="roleBadge">
                {role === 'editor' ? 'Editor' : 'Viewer'}
              </span>
            </div>

            <div className="menu-separator" role="separator" />

            <button
              type="button"
              role="menuitem"
              className="menu-item"
              id="menuHomeBtn"
              onClick={() => {
                closeMenu();
                setView('main');
              }}
            >
              <span className="m-icon" aria-hidden="true">🏠</span>
              <span>Home</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="menu-item"
              id="menuHistBtn"
              onClick={() => {
                closeMenu();
                openHistoryModal();
              }}
            >
              <span className="m-icon" aria-hidden="true">🕒</span>
              <span>History</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="menu-item"
              id="menuStatsBtn"
              onClick={() => {
                closeMenu();
                setView('stats');
              }}
            >
              <span className="m-icon" aria-hidden="true">📈</span>
              <span>Analytics</span>
            </button>

            {hasTs && (
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                id="menuTsBtn"
                onClick={() => {
                  closeMenu();
                  setView('time');
                }}
              >
                <span className="m-icon" aria-hidden="true">⏱</span>
                <span>My timesheet</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              className="menu-item"
              id="menuSampBtn"
              onClick={() => {
                closeMenu();
                setView('samp');
              }}
            >
              <span className="m-icon" aria-hidden="true">💧</span>
              <span>Line Sample</span>
            </button>

            {canWrite && (
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                id="menuLimBtn"
                onClick={() => {
                  closeMenu();
                  openLimitsModal();
                }}
              >
                <span className="m-icon" aria-hidden="true">⚙️</span>
                <span>TDS limits</span>
              </button>
            )}

            {canWrite && (
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                id="menuCalcBtn"
                onClick={() => {
                  closeMenu();
                  setView('calc');
                }}
              >
                <span className="m-icon" aria-hidden="true">🧮</span>
                <span>Blend calculator</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              className="menu-item"
              id="menuXlBtn"
              onClick={() => {
                closeMenu();
                openExcelModal();
              }}
            >
              <span className="m-icon" aria-hidden="true">📊</span>
              <span>Export Excel</span>
            </button>

            <div className="menu-separator" role="separator" />

            <button
              type="button"
              role="menuitem"
              className="menu-item menu-item-danger"
              id="logout"
              onClick={handleLogout}
            >
              <span className="m-icon" aria-hidden="true">🚪</span>
              <span id="logoutText">
                {logoutConfirm
                  ? `${pendingCount} unsynced will be lost — tap again`
                  : 'Log out'}
              </span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
