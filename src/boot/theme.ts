/**
 * Theme bootstrap. Runs before React renders so the first paint already has the
 * right palette (the CSP forbids an inline script, so this is a module import).
 * The choice is stored under its own key; the existing plantlog_* keys are not
 * touched.
 */
export type ThemeName = 'dark' | 'light';

const KEY = 'plantlog_theme';

export function systemTheme(): ThemeName {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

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
  return storedTheme() ?? systemTheme();
}

export function applyTheme(theme: ThemeName): void {
  document.documentElement.dataset.theme = theme;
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
applyTheme(storedTheme() ?? systemTheme());
