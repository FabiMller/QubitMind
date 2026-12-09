/**
 * Farbe aus einer CSS-Variable (src/theme/colors.css).
 * Ohne Transparenz → reines var(); mit Transparenz (z. B. bg-card/95) →
 * color-mix mit festem Prozentwert. Bewusst ohne calc(), da ältere
 * iOS-Safari-Versionen calc() in color-mix() verwerfen (Fläche wird sonst transparent).
 */
const themeColor =
  (variable) =>
  ({ opacityValue } = {}) => {
    const alpha = Number(opacityValue);
    if (opacityValue === undefined || !Number.isFinite(alpha) || alpha >= 1) return `var(${variable})`;
    const pct = Math.round(alpha * 1000) / 10;
    return `color-mix(in srgb, var(${variable}) ${pct}%, transparent)`;
  };

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Farben kommen aus src/theme/colors.css (Hex-Variablen).
      // color-mix ermöglicht Transparenz-Stufen wie bg-accent/20 auch mit Hex-Werten.
      colors: {
        app: themeColor('--color-bg'),
        card: themeColor('--color-surface'),
        line: themeColor('--color-border'),
        ink: themeColor('--color-text'),
        muted: themeColor('--color-text-muted'),
        accent: themeColor('--color-brand'),
        'accent-ink': themeColor('--color-on-brand'),
        'accent-fg': themeColor('--color-brand-text'),
        danger: themeColor('--color-danger'),
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        // JournalSpace: Newsreader (lokal über @fontsource eingebunden, siehe main.tsx)
        journal: ['Newsreader', 'Georgia', '"Times New Roman"', 'serif'],
      },
      screens: {
        touch: { raw: '(hover: none)' },
      },
      keyframes: {
        'flip-in': {
          '0%': { transform: 'perspective(1200px) rotateX(-8deg)', opacity: '0.4' },
          '100%': { transform: 'perspective(1200px) rotateX(0deg)', opacity: '1' },
        },
        'sheet-up': {
          '0%': { transform: 'translateY(24px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'sheet-up': 'sheet-up 240ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        'flip-in': 'flip-in 220ms cubic-bezier(0.2, 0.7, 0.2, 1)',
        'fade-in': 'fade-in 180ms ease-out',
      },
    },
  },
  // Opacity-Hilfsvariablen (--tw-bg-opacity …) abschalten, damit Transparenz als feste Zahl ankommt
  corePlugins: {
    backgroundOpacity: false,
    textOpacity: false,
    borderOpacity: false,
    divideOpacity: false,
    placeholderOpacity: false,
    ringOpacity: false,
  },
  plugins: [],
};
