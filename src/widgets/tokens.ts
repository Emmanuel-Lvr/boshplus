/**
 * The widget family's design tokens. The widget view itself (`OllieWidget.tsx`) runs in an isolated runtime and cannot import this
 * file, so it repeats the colours it uses inside its own function; `widgets.test.ts` checks that every colour here appears there,
 * so the two cannot drift apart. Change a token here, then in the widget, and the test tells you if one was missed.
 */
export const widgetTokens = {
  color: {
    navy: '#071B72',
    royal: '#164BFF',
    electric: '#2478FF',
    purple: '#6418D8',
    orange: '#FF941F',
    gold: '#FFD23F',
    white: '#FFFFFF',
    lavender: '#EAEAFF',
    /** Derived, not in the brand palette: the dark-mode end of the blue-to-purple gradient. */
    deepPurple: '#3A0F8F',
  },
  /** Gradient stops, top-left to bottom-right. */
  gradient: {
    smallCard: ['navy', 'royal'],
    cardLight: ['royal', 'purple'],
    cardDark: ['navy', 'deepPurple'],
    flame: ['gold', 'orange'],
  },
  /** Points. Outer padding is the widget's own breathing room; the gaps sit between blocks. */
  space: { padSmall: 14, pad: 16, gapS: 4, gapM: 8, gapL: 12 },
  /** Corner radii in points: panels inside the widget (the widget's own corners come from iOS). */
  radius: { panel: 16, chip: 999 },
  /** Font sizes in points (rounded system design, heavy for numbers and headlines). */
  type: { streakSmall: 46, streakMedium: 34, streakLarge: 56, headline: 15, headlineLarge: 18, body: 11, label: 10 },
  /** White at the strengths used for panels and quiet text. */
  alpha: { panel: '24', chipQuiet: '38', textSoft: 'D9' },
} as const;

export type WidgetTokens = typeof widgetTokens;
