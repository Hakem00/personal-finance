/**
 * Shared "Obsidian & Champagne" True-Black Luxury Theme
 * Designed for a calm, executive, high-contrast offline personal finance experience.
 */
export const LUXURY_THEME = {
  // True black canvas & subtle obsidian elevation ladder
  bg: '#000000',
  surface: '#0B0B0E',
  surfaceElevated: '#121216',
  surfaceHover: '#17171D',

  // Hairline borders
  border: '#1F1F26',
  borderStrong: '#2D2D38',
  hairline: 'rgba(255, 255, 255, 0.07)',

  // Champagne gold primary brand accent
  gold: '#D4AF37',
  goldLight: '#E8CC6F',
  goldSoft: 'rgba(212, 175, 55, 0.10)',
  goldBorder: 'rgba(212, 175, 55, 0.34)',

  // Typography hierarchy
  text: '#F5F5F7',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',

  // Restrained financial semantic accents
  positive: '#34D399',
  positiveSoft: 'rgba(52, 211, 153, 0.12)',
  negative: '#F43F5E',
  negativeSoft: 'rgba(244, 63, 94, 0.12)',
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.12)',
  info: '#93C5FD',
  infoSoft: 'rgba(147, 197, 253, 0.12)',
  violet: '#C4B5FD',
  violetSoft: 'rgba(196, 181, 253, 0.12)',
} as const;
