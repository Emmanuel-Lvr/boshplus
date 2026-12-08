// Builds app/fonts/material-symbols-outlined.woff2: Material Symbols Outlined cut down to the icons the site
// uses, so the icon font stays a few KB instead of ~3 MB. Run `npm run icons` after adding an icon.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCAN = ['app', 'components', 'lib', 'content'];
// Icons chosen at runtime (ternaries, lookups) that the patterns below can't see.
const EXTRA = [
  'arrow_back', 'arrow_forward', 'cancel', 'check', 'check_circle', 'chevron_right', 'close', 'contrast', 'dark_mode',
  'error', 'home', 'light_mode', 'menu', 'person', 'progress_activity', 'radio_button_unchecked', 'school', 'quiz', 'forum',
  'star', 'north_east', 'notifications', 'download', 'favorite', 'add', 'remove', 'swipe_vertical', 'play_arrow',
  'phone_iphone', 'pause', 'qr_code_2', 'arrow_outward', 'south', 'lock', 'sync_alt', 'gavel', 'shield', 'send',
  // readiness check: subject icons (tools/readiness), the intro's at-a-glance row
  'code', 'functions', 'bolt', 'science', 'dns', 'psychology', 'schedule', 'menu_book', 'lock_open', 'history',
  // about / contact / help / download / schools pages (icons named in content lists)
  'target', 'verified_user', 'translate', 'mail', 'help', 'flag', 'local_fire_department', 'workspace_premium', 'android', 'timer', 'fact_check', 'calculate',
  // the hero's phone: the app's Papers tab
  'description',
];

async function walk(p) {
  const full = path.join(root, p);
  const stat = await readdir(full, { withFileTypes: true }).catch(() => null);
  if (!stat) return [full];
  const out = [];
  for (const d of stat) {
    if (d.name === 'node_modules' || d.name.startsWith('.')) continue;
    const rel = path.join(p, d.name);
    if (d.isDirectory()) out.push(...(await walk(rel)));
    else if (/\.(tsx?|mjs)$/.test(d.name)) out.push(path.join(root, rel));
  }
  return out;
}

const names = new Set(EXTRA);
const patterns = [
  /\b(?:name|icon|iconRight|pillIcon)=["']([a-z0-9_]+)["']/g,
  /\bicon:\s*["']([a-z0-9_]+)["']/g,
  /\b(?:name|icon)=\{[^}]*?["']([a-z0-9_]+)["'][^}]*?["']([a-z0-9_]+)["']/g,
];
for (const p of SCAN) {
  for (const file of await walk(p)) {
    const src = await readFile(file, 'utf8');
    for (const re of patterns) for (const m of src.matchAll(re)) m.slice(1).forEach((n) => n && names.add(n));
  }
}

const list = [...names].filter((n) => /^[a-z0-9_]+$/.test(n)).sort();
const url = `https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,500,0..1,0&icon_names=${list.join(',')}&display=block`;
const css = await (
  await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' } })
).text();
const fontUrl = css.match(/src:\s*url\(([^)]+)\)/)?.[1];
if (!fontUrl) {
  console.error('Google Fonts did not return a font. Response:\n', css.slice(0, 500));
  process.exit(1);
}
const font = Buffer.from(await (await fetch(fontUrl)).arrayBuffer());
await mkdir(path.join(root, 'app/fonts'), { recursive: true });
await writeFile(path.join(root, 'app/fonts/material-symbols-outlined.woff2'), font);
console.log(`Icon font: ${list.length} icons, ${(font.length / 1024).toFixed(1)} KB`);
console.log(list.join(' '));
