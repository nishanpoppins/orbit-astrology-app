/**
 * Orbit theme system — dark is the signature/default appearance,
 * light is the original warm editorial design, system follows device
 * only when explicitly selected. Semantic tokens mirror the CSS
 * variables in styles.css.
 */
export type Appearance = 'dark' | 'light' | 'system';

export const darkTokens = {
  background: '#131314',
  backgroundSecondary: '#161616',
  surfaceElevated: '#1D1D1D',
  surface: '#21201F',
  textPrimary: '#F5F1EB',
  textSecondary: '#AAA6A1',
  textMuted: '#88847F',
  accent: '#FF945C',
  accentSecondary: '#FFC19B',
  border: '#303030',
  buttonPrimary: '#F5F1EB',
  buttonText: '#111111',
  navigationActive: '#FF945C',
  navigationInactive: '#969696',
} as const;

export const lightTokens = {
  background: '#FFFFFF',
  backgroundSecondary: '#F3EBE1',
  surfaceElevated: '#FFFDF9',
  surface: '#F3EBE1',
  textPrimary: '#191815',
  textSecondary: '#77736E',
  textMuted: '#77736E',
  accent: '#CC4E0B',
  accentSecondary: '#F4A261',
  border: '#E5E0DA',
  buttonPrimary: '#171512',
  buttonText: '#FFFFFF',
  navigationActive: '#CC4E0B',
  navigationInactive: '#77736E',
} as const;

export function resolveDark(appearance: Appearance): boolean {
  if (appearance === 'dark') return true;
  if (appearance === 'light') return false;
  return typeof matchMedia !== 'undefined'
    && matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Apply theme to the document: CSS tokens, status bar, colour scheme. */
export function applyTheme(appearance: Appearance): boolean {
  const dark = resolveDark(appearance);
  document.documentElement.dataset.dark = String(dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? darkTokens.background : lightTokens.background);
  return dark;
}
