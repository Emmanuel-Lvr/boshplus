/**
 * The app's side of the 3D bench: the page to load (with the first instrument filled in), the messages the page sends,
 * and the commands the app sends back. The page itself is built by scripts/lab3d/build-bundle.mjs from src/lab3d/studio.
 */

import { LAB3D_HTML } from './studio.generated';

export type BenchControl =
  | { t: 'range'; index: number; label: string; min: number; max: number; step: number; value: number; text: string }
  | { t: 'buttons'; index: number; items: { label: string; main: boolean }[] };

export interface BenchState {
  key: string;
  lab: string;
  title: string;
  desc: string;
  /** "VOLUME · cm³": what the reading is. */
  hud: string;
  reading: string;
  status: string;
  controls: BenchControl[];
  parts: string[];
  selected: number;
  partInfo: string;
  mistakes: string[];
  labels: boolean;
  spin: boolean;
}

export type BenchMessage = { type: 'ready' } | ({ type: 'state' } & BenchState) | { type: 'error'; message: string };

export type BenchCommand =
  | { type: 'open'; key: string }
  | { type: 'press'; label: string }
  | { type: 'range'; index: number; value: number }
  | { type: 'part'; index: number }
  | { type: 'reset' }
  | { type: 'labels'; on: boolean }
  | { type: 'spin'; on: boolean }
  | { type: 'inset'; bottom: number };

const KEY = /^[a-z]{2,20}$/;

/** The bench page with `key` on the bench first. Only plain instrument keys are put into the page. */
export function benchHtml(key: string): string {
  return LAB3D_HTML.replace('__LAB3D_START__', KEY.test(key) ? key : 'titration');
}

/** The script that hands one command to the page (JSON keeps the values from being read as code). */
export function commandScript(cmd: BenchCommand): string {
  return `window.lab3d&&window.lab3d.handle(${JSON.stringify(cmd)});true;`;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function control(c: unknown): BenchControl | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  if (o.t === 'range') return { t: 'range', index: num(o.index), label: str(o.label), min: num(o.min), max: num(o.max, 1), step: num(o.step, 1) || 1, value: num(o.value), text: str(o.text) };
  if (o.t === 'buttons' && Array.isArray(o.items)) {
    const items = o.items.filter((i): i is { label: string; main?: boolean } => !!i && typeof (i as { label?: unknown }).label === 'string').map((i) => ({ label: i.label, main: !!i.main }));
    return { t: 'buttons', index: num(o.index), items };
  }
  return null;
}

/** Reads a message from the page; anything that is not one of ours comes back as null. */
export function parseBenchMessage(data: string): BenchMessage | null {
  let o: Record<string, unknown>;
  try {
    const v: unknown = JSON.parse(data);
    if (!v || typeof v !== 'object') return null;
    o = v as Record<string, unknown>;
  } catch {
    return null;
  }
  if (o.type === 'ready') return { type: 'ready' };
  if (o.type === 'error') return { type: 'error', message: str(o.message) || 'The 3D bench could not start.' };
  if (o.type !== 'state') return null;
  return {
    type: 'state',
    key: str(o.key),
    lab: str(o.lab),
    title: str(o.title),
    desc: str(o.desc),
    hud: str(o.hud),
    reading: str(o.reading),
    status: str(o.status),
    controls: Array.isArray(o.controls) ? o.controls.map(control).filter((c): c is BenchControl => !!c) : [],
    parts: Array.isArray(o.parts) ? o.parts.filter((p): p is string => typeof p === 'string') : [],
    selected: num(o.selected, -1),
    partInfo: str(o.partInfo),
    mistakes: Array.isArray(o.mistakes) ? o.mistakes.filter((m): m is string => typeof m === 'string') : [],
    labels: o.labels !== false,
    spin: o.spin === true,
  };
}

/** "VOLUME · cm³" → { name: "Volume", unit: "cm³" }. */
export function splitHud(hud: string): { name: string; unit: string } {
  const [name, unit] = hud.split('·').map((s) => s.trim());
  const nice = name ? name.charAt(0) + name.slice(1).toLowerCase() : '';
  return { name: nice, unit: unit ?? '' };
}
