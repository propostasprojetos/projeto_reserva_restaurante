import { DEFAULT_THEME_COLORS } from './constants';

export interface ThemeColors {
  primary_color: string;
  accent_color: string;
  background_color: string;
  surface_color: string;
  text_muted_color: string;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHex(value: string | null | undefined, fallback: string): string {
  if (value && HEX_COLOR_RE.test(value.trim())) return value.trim();
  return fallback;
}

/**
 * Escurece levemente uma cor hexadecimal para estados hover.
 */
function darkenHex(hex: string, factor = 0.85): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Escolhe texto claro ou escuro garantindo legibilidade básica (luminância relativa).
 */
function pickContrastForeground(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.62 ? '#1C2421' : '#FFFFFF';
}

export function applyRestaurantTheme(colors?: Partial<ThemeColors> | null): void {
  const root = document.documentElement;
  const primary = sanitizeHex(colors?.primary_color, DEFAULT_THEME_COLORS.primary);
  const accent = sanitizeHex(colors?.accent_color, DEFAULT_THEME_COLORS.accent);
  const background = sanitizeHex(colors?.background_color, DEFAULT_THEME_COLORS.background);
  const surface = sanitizeHex(colors?.surface_color, DEFAULT_THEME_COLORS.surface);
  const textMuted = sanitizeHex(colors?.text_muted_color, DEFAULT_THEME_COLORS.textMuted);

  root.style.setProperty('--brand-primary', primary);
  root.style.setProperty('--brand-primary-hover', darkenHex(primary, 0.82));
  root.style.setProperty('--brand-primary-foreground', pickContrastForeground(primary));

  root.style.setProperty('--brand-accent', accent);
  root.style.setProperty('--brand-accent-hover', darkenHex(accent, 0.88));
  root.style.setProperty('--brand-accent-foreground', pickContrastForeground(accent));

  root.style.setProperty('--bg-page', background);
  root.style.setProperty('--bg-surface', surface);
  root.style.setProperty('--text-secondary', textMuted);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', primary);
}

export function resetRestaurantTheme(): void {
  applyRestaurantTheme({
    primary_color: DEFAULT_THEME_COLORS.primary,
    accent_color: DEFAULT_THEME_COLORS.accent,
    background_color: DEFAULT_THEME_COLORS.background,
    surface_color: DEFAULT_THEME_COLORS.surface,
    text_muted_color: DEFAULT_THEME_COLORS.textMuted,
  });
}
