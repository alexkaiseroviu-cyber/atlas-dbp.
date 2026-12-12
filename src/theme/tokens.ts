/** ATLAS Studio design system — industrial precision tool, not generic camera chrome. */

export const darkColors = {
  bg: '#0B0E12',
  bgElevated: '#12171E',
  panel: '#161C24',
  panel2: '#1C2430',
  raised: '#243041',
  line: '#2E3A48',
  lineStrong: '#3D4C5E',
  text: '#F3F5F7',
  textMuted: '#9AA6B2',
  textDim: '#6E7B88',
  accent: '#2B7FD6',
  accentSoft: '#1A3A55',
  success: '#2FA894',
  warning: '#D3922E',
  danger: '#D25555',
  grid: '#243041',
  axisX: '#E06C6C',
  axisY: '#3CBAA8',
  axisZ: '#3D9CF0',
} as const;

export const lightColors = {
  bg: '#F4F6F8',
  bgElevated: '#FFFFFF',
  panel: '#FFFFFF',
  panel2: '#EEF2F6',
  raised: '#E4EAF0',
  line: '#D5DCE4',
  lineStrong: '#B7C2CE',
  text: '#12171E',
  textMuted: '#5B6774',
  textDim: '#5B6774',
  accent: '#155FA8',
  accentSoft: '#D7E8F8',
  success: '#157A6C',
  warning: '#8A5A12',
  danger: '#B03636',
  grid: '#D5DCE4',
  axisX: '#C94444',
  axisY: '#1F8F7F',
  axisZ: '#1F7AD1',
} as const;

export type ColorTokens = {
  bg: string;
  bgElevated: string;
  panel: string;
  panel2: string;
  raised: string;
  line: string;
  lineStrong: string;
  text: string;
  textMuted: string;
  textDim: string;
  accent: string;
  accentSoft: string;
  success: string;
  warning: string;
  danger: string;
  grid: string;
  axisX: string;
  axisY: string;
  axisZ: string;
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
} as const;

export const typography = {
  brand: {
    fontSize: 22,
    fontWeight: '700' as const,
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 18,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
  },
  body: {
    fontSize: 14,
    fontWeight: '400' as const,
  },
  label: {
    fontSize: 12,
    fontWeight: '600' as const,
    letterSpacing: 0.8,
  },
  mono: {
    fontSize: 12,
    fontWeight: '500' as const,
    fontVariant: ['tabular-nums'] as const,
  },
};

export const product = {
  name: 'ATLAS Studio',
  tagline: 'Scan. Refine. Ship.',
  version: '0.4.0',
  phase: 'Phase 6 library collections + package manifests',
};
