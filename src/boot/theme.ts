/**
 * Theme bootstrap. Runs before React renders so the first paint already has the
 * right palette (the CSP forbids an inline script, so this is a module import).
 *
 * Clean Light decides: the app opens in the LIGHT theme for everyone, the dark
 * theme is opt-in through the toggle, and a stored choice always wins. The
 * preference lives under its own key; the existing plantlog_* keys are untouched.
 */
export type ThemeName = 'dark' | 'light';

const KEY = 'plantlog_theme';

/** Light is the product default; the OS preference no longer decides. */
export const DEFAULT_THEME: ThemeName = 'light';

const THEME_COLOR: Record<ThemeName, string> = {
  light: '#f6f9fb',
  dark: '#0d1519',
};

export function storedTheme(): ThemeName | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

export function currentTheme(): ThemeName {
  const applied = document.documentElement.dataset.theme;
  if (applied === 'light' || applied === 'dark') return applied;
  return storedTheme() ?? DEFAULT_THEME;
}

export function applyTheme(theme: ThemeName): void {
  document.documentElement.dataset.theme = theme;
  // Keep the browser UI (address bar / status bar) in the same family.
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute('content', THEME_COLOR[theme]));
}

export function setTheme(theme: ThemeName): void {
  applyTheme(theme);
  try {
    window.localStorage.setItem(KEY, theme);
  } catch {
    // Private mode / quota: the theme still applies for this session.
  }
}

export function toggleTheme(): ThemeName {
  const next: ThemeName = currentTheme() === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

// Applied immediately so the very first paint matches the saved preference.
applyTheme(storedTheme() ?? DEFAULT_THEME);
