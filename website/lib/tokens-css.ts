import { edge, palette, radii, subjectColors, type PaletteKey } from '@/tokens';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const vars = (theme: 'light' | 'dark') =>
  (Object.keys(palette[theme]) as PaletteKey[]).map((k) => `--bp-${kebab(k)}:${palette[theme][k]};`).join('');

const shared = [
  ...Object.entries(subjectColors).map(([k, v]) => `--bp-subject-${k}:${v};`),
  ...Object.entries(radii).map(([k, v]) => `--bp-radius-${k}:${v};`),
  ...Object.entries(edge).map(([k, v]) => `--bp-edge-${k}:${v};`),
].join('');

/**
 * The tokens as CSS variables. Light is the default, dark follows the system unless the visitor picked a
 * theme (the toggle sets `data-theme` on <html>), and `color-scheme` keeps form controls in step.
 */
export const tokensCss = [
  `:root{${shared}${vars('light')}color-scheme:light;}`,
  `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${vars('dark')}color-scheme:dark;}}`,
  `:root[data-theme="dark"]{${vars('dark')}color-scheme:dark;}`,
].join('\n');
