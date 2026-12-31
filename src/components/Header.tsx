import React, { useEffect, useState } from 'react';
import { useApp } from '../store/AppContext.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

export interface HeaderProps {
  navOpen: boolean;
  onToggleNav: () => void;
  /** The hamburger only renders for views that actually own a sidebar. */
  showNav?: boolean;
}

/**
 * Mobile top bar only: the hamburger opens the side navigation, where the
 * destinations and the account now live (desktop has no header at all — the
 * sidebar is always visible). The bar still hides on downward scroll like the
 * legacy app, and never hides while the drawer or a modal is open.
 */
export const Header: React.FC<HeaderProps> = ({ navOpen, onToggleNav, showNav = true }) => {
  const { activeModal } = useApp();
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);

  useEffect(() => {
    let lastScrollY = window.pageYOffset || 0;
    const SCROLL_DELTA = 8;

    const handleScroll = () => {
      if (navOpen || activeModal !== 'none') return;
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
  }, [navOpen, activeModal]);

  return (
    <header
      className={`top${isHeaderHidden ? ' top--hidden' : ''}`}
      role="banner"
      id="appHeader"
    >
      {showNav && (
        <button
          type="button"
          className="hamburger"
          id="navToggle"
          aria-label={navOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={navOpen}
          aria-controls="sideNav"
          onClick={onToggleNav}
        >
          <span />
          <span />
          <span />
        </button>
      )}

      <div className="brand">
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
        <div>
          <h1 dir="rtl">محطة مصنع بانوراما</h1>
          <div className="sub2">Panorama Factory Station · Shift Log</div>
        </div>
      </div>

      <ThemeToggle compact />
    </header>
  );
};
