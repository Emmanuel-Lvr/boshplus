import 'server-only';

import { cacheLife } from 'next/cache';

import appContent from '@/generated/app-content.json';
import { dict } from '@/lib/dict';
import { HTML_LANG } from '@/lib/i18n';

import { rpc, supabaseConfig } from './supabase';

/** Totals from the app's database (supabase/migrations/0013_website_stats.sql). */
interface LiveTotals {
  students: number;
  answered: number;
}

export interface StatTile {
  /** The number as shown, e.g. "1,200+". */
  value: string;
  /** The same number without formatting, for the count-up (components/sections/StatsFx.tsx). */
  n: number;
  /** What follows the number ("+" for live counts, which are rounded down). */
  suffix: string;
  label: string;
}



/**
 * Students learning and questions answered, from Supabase. Cached for an hour (fetched again in the background
 * after that), so the database is asked at most about once an hour however busy the site is. Null when the
 * database is not set up or could not be reached; then only the lesson counts are shown.
 */
async function liveTotals(): Promise<LiveTotals | null> {
  'use cache';
  const config = supabaseConfig();
  if (!config) {
    cacheLife('hours');
    return null;
  }
  try {
    const totals = await rpc<LiveTotals>(config, 'website_stats');
    cacheLife('hours');
    return { students: Number(totals.students) || 0, answered: Number(totals.answered) || 0 };
  } catch (e) {
    console.warn('[stats]', e instanceof Error ? e.message : e);
    cacheLife('minutes'); // try again soon
    return null;
  }
}

/** 137 → 130, 1,234 → 1,200, 52,345 → 52,000: a growing count, rounded down (and shown with "+") so it is never overstated. */
export function roundedDown(n: number) {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(n, 1))) - 1);
  return Math.floor(n / step) * step;
}

/**
 * The three numbers on the stats card. Lessons always come from the app's own course files
 * (generated/app-content.json). The two live numbers only appear once they pass the thresholds in content/en.ts;
 * until then their places go to the course and unit counts, which are just as real.
 */
export async function statTiles(): Promise<{ tiles: StatTile[]; live: boolean }> {
  const c = appContent;
  const { stats: copy, lang } = await dict();
  const locale = HTML_LANG[lang];
  const exact = (n: number, label: string): StatTile => ({ value: n.toLocaleString(locale), n, suffix: '', label });
  const atLeast = (n: number, label: string): StatTile => {
    const down = roundedDown(n);
    return { value: `${down.toLocaleString(locale)}+`, n: down, suffix: '+', label };
  };
  const totals = await liveTotals();
  const lessons = exact(c.lessons, copy.labels.lessons(c.subjects));
  const courses = exact(c.courses, copy.labels.courses(c.levels));
  const units = exact(c.units, copy.labels.units);

  const answered = totals && totals.answered >= copy.showLiveAt.answered ? atLeast(totals.answered, copy.labels.answered) : null;
  const students = totals && totals.students >= copy.showLiveAt.students ? atLeast(totals.students, copy.labels.students) : null;

  return {
    tiles: [lessons, answered ?? units, students ?? courses],
    live: Boolean(answered || students),
  };
}
