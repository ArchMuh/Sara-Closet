/**
 * Minimal editorial design system: pure black/white, hairlines, square corners,
 * thin uppercase sans for UI and a high-contrast Didone serif (Bodoni Moda, OFL) for display text.
 * A single muted-rose accent is used sparingly (highlights, "sample" tags, warnings).
 */
export const palettes = {
  light: {
    bg: '#FFFFFF',
    text: '#000000',
    textMuted: '#707070',
    hairline: '#E2E2E2',
    surface: '#F6F6F6',
    /** Background behind garment photos: product-shot grey so tiles stay visible on the white page. */
    photoBg: '#F3F3F1',
    inverseBg: '#000000',
    inverseText: '#FFFFFF',
    accent: '#B25C73',
    danger: '#B3261E',
    overlay: 'rgba(0,0,0,0.55)',
  },
  dark: {
    bg: '#000000',
    text: '#FFFFFF',
    textMuted: '#8F8F8F',
    hairline: '#2B2B2B',
    surface: '#0E0E0E',
    /** Pure white product tiles on black, like an e-commerce catalogue. */
    photoBg: '#FFFFFF',
    inverseBg: '#FFFFFF',
    inverseText: '#000000',
    accent: '#D07A90',
    danger: '#FF6B61',
    overlay: 'rgba(0,0,0,0.7)',
  },
};

export type Palette = typeof palettes.light;

export const fonts = {
  display: 'BodoniModa_400Regular',
  light: 'Inter_300Light',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
};

/** "SARA" width ≈ 2.81 × font size in Bodoni Moda Regular (measured), used to fill the screen width. */
export const WORDMARK_WIDTH_RATIO = 2.81;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };

/** Minimum touch target (Apple HIG 44pt, Material 48dp). */
export const HIT = 48;

export const type = {
  display: { fontFamily: fonts.display, fontSize: 40, letterSpacing: -0.5, lineHeight: 46 },
  displaySm: { fontFamily: fonts.display, fontSize: 28, letterSpacing: -0.3, lineHeight: 34 },
  label: { fontFamily: fonts.light, fontSize: 14, letterSpacing: 1.1, textTransform: 'uppercase' as const },
  labelStrong: { fontFamily: fonts.medium, fontSize: 14, letterSpacing: 1.1, textTransform: 'uppercase' as const },
  small: { fontFamily: fonts.light, fontSize: 12, letterSpacing: 0.9, textTransform: 'uppercase' as const },
  body: { fontFamily: fonts.light, fontSize: 15, lineHeight: 22, letterSpacing: 0.2 },
  bodyStrong: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, letterSpacing: 0.2 },
};
