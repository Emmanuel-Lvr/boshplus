const { colors, game, brand, borderRadius, spacing, typography } = require('./src/theme/tokens');

/** Every colour is a CSS variable (see scripts/gen-theme-css.js) so classes follow light / dark. */
const themed = (prefix, tokens) => Object.fromEntries(Object.keys(tokens).map((k) => [k, `rgb(var(--${prefix}-${k}) / <alpha-value>)`]));

const fontSize = Object.fromEntries(
  Object.entries(typography).map(([name, t]) => [
    name,
    [`${t.size}px`, { lineHeight: `${t.lineHeight}px`, letterSpacing: `${t.letterSpacing}px` }],
  ]),
);

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: { ...themed('c', colors), game: themed('game', game), brand: themed('brand', brand) },
      borderRadius: Object.fromEntries(
        Object.entries(borderRadius).map(([k, v]) => [k, `${v}px`]),
      ),
      spacing: Object.fromEntries(Object.entries(spacing).map(([k, v]) => [k, `${v}px`])),
      fontSize,
    },
  },
  plugins: [],
};
