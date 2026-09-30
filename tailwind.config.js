const { colors, game, brand, borderRadius, spacing, typography } = require('./src/theme/tokens');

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
      colors: { ...colors, game, brand },
      borderRadius: Object.fromEntries(
        Object.entries(borderRadius).map(([k, v]) => [k, `${v}px`]),
      ),
      spacing: Object.fromEntries(Object.entries(spacing).map(([k, v]) => [k, `${v}px`])),
      fontSize,
    },
  },
  plugins: [],
};
