import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../store/AppContext.tsx';
import { roleBadgeLabel } from '../domain/roles.ts';
import { ThemeToggle } from './ThemeToggle.tsx';

interface NavItemProps {
  id: string;
  icon: string;
  label: string;
  active?: boolean;
  onClick: () => void;
}

const NavItem: React.FC<NavItemProps> = ({ id, icon, label, active, onClick }) => (
  <button
    type="button"
    id={id}
    className={`side-item${active ? ' is-on' : ''}`}
    aria-current={active ? 'page' : undefined}
    onClick={onClick}
  >
    <span className="side-icon" aria-hidden="true">
      {icon}
    </span>
    <span>{label}</span>
  </button>
);

export interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Persistent navigation rail: brand on top, grouped destinations in the middle,
 * and the account (profile + log out) pinned to the bottom. On phones it becomes
 * an off-canvas drawer opened by the hamburger in the header.
 */
export const Sidebar: React.FC<SidebarProps> = ({ open, onClose }) => {
  const {
    role,
    canWrite,
    canAccessPage,
    currentView,
    userName,
    userEmail,
    userInitials,
    setView,
    signOut,
    discardQueue,
    pendingCount,
    openLimitsModal,
    activeModal,
  } = useApp();

  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const canWater = canAccessPage('water');
  const timerRef = useRef<number | null>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Drawer behaviour: scroll lock, focus the first destination, Escape to close.
  useEffect(() => {
    if (!open) return;
    const first = panelRef.current?.querySelector<HTMLButtonElement>('.side-item');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  // Opening a modal from the drawer should not leave the drawer on top of it.
  useEffect(() => {
    if (open && activeModal !== 'none') onClose();
  }, [open, activeModal, onClose]);

  const go = (fn: () => void) => {
    fn();
    onClose();
  };

  const handleLogout = () => {
    if (pendingCount && !logoutConfirm) {
      setLogoutConfirm(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setLogoutConfirm(false);
        timerRef.current = null;
      }, 4000);
      return;
    }
    setLogoutConfirm(false);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    discardQueue();
    onClose();
    void signOut('');
  };

  return (
    <>
      <div
        className={`nav-scrim${open ? ' is-open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <nav
        ref={panelRef as React.RefObject<HTMLElement>}
        id="sideNav"
        className={`side-nav${open ? ' is-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="side-brand">
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="23" fill="currentColor" opacity="0.2" />
            <path d="M24 9c5 7 10 12 10 18a10 10 0 0 1-20 0c0-6 5-11 10-18z" fill="#fff" />
            <path
              d="M19 28a5 5 0 0 0 5 5"
              stroke="currentColor"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
          <div className="side-brand-text">
            <b>Panorama</b>
            <small>Factory Station · Shift Log</small>
          </div>
          <button
            type="button"
            className="side-close"
            id="navClose"
            onClick={onClose}
            aria-label="Close navigation"
          >
            ✕
          </button>
        </div>

        <div className="side-scroll">
          <div className="side-group">
            <span className="side-label">Water Station</span>
            {canWater && (
              <NavItem
                id="navWaterBtn"
                icon="💧"
                label="Water Station"
                active={currentView === 'main'}
                onClick={() => go(() => setView('main'))}
              />
            )}
            {canWater && (
              <NavItem
                id="navSampBtn"
                icon="🧪"
                label="Line Sample"
                active={currentView === 'samp'}
                onClick={() => go(() => setView('samp'))}
              />
            )}
            {canWater && canWrite && (
              <NavItem
                id="navCalcBtn"
                icon="🧮"
                label="Blend calculator"
                active={currentView === 'calc'}
                onClick={() => go(() => setView('calc'))}
              />
            )}
            {canWater && canWrite && (
              <NavItem
                id="navLimBtn"
                icon="⚙️"
                label="TDS Limits"
                active={activeModal === 'limits'}
                onClick={() => go(openLimitsModal)}
              />
            )}
          </div>
        </div>

        <div className="side-foot">
          <ThemeToggle />
          <div className="side-profile">
            <span className="side-avatar" id="sideInitials" aria-hidden="true">
              {userInitials}
            </span>
            <div className="side-profile-text">
              <b id="sideName">{userName}</b>
              <small id="sideEmail">{userEmail}</small>
            </div>
            <span className="badge" id="roleBadge">
              {roleBadgeLabel(role)}
            </span>
          </div>
          <button
            type="button"
            className="side-logout"
            id="logout"
            onClick={handleLogout}
          >
            <span aria-hidden="true">🚪</span>
            <span id="logoutText">
              {logoutConfirm
                ? `${pendingCount} unsynced will be lost — tap again`
                : 'Log out'}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
