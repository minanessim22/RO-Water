import React, { useEffect, useState } from 'react';
import { currentTheme, storedTheme, systemTheme, toggleTheme, type ThemeName } from '../boot/theme.ts';

export interface ThemeToggleProps {
  /** Icon-only variant for the phone top bar. */
  compact?: boolean;
}

const MoonIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
    <path
      d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SunIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Dark/light switch. The stored preference wins; when nothing is stored the
 * system setting is followed live.
 */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact }) => {
  const [theme, setThemeState] = useState<ThemeName>(() => currentTheme());

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => {
      if (!storedTheme()) setThemeState(systemTheme());
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const next = theme === 'dark' ? 'Light mode' : 'Dark mode';

  return (
    <button
      type="button"
      id="themeToggle"
      className={`theme-toggle${compact ? ' is-compact' : ''}`}
      onClick={() => setThemeState(toggleTheme())}
      aria-label={`Switch to ${next}`}
      aria-pressed={theme === 'light'}
      title={`Switch to ${next}`}
      data-theme-toggle={theme}
    >
      <span className="theme-icon" aria-hidden="true">
        {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
      </span>
      {!compact && <span>{next}</span>}
    </button>
  );
};
