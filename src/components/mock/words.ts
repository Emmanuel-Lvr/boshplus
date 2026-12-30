import type { Translate } from '@/i18n';
import { untilOf } from '@/mock/face';

/** "12 days to go", "3 hours to go", "20 minutes to go". */
export function untilWords(t: Translate, at: number, now: number): string {
  const { unit, n } = untilOf(at, now);
  return unit === 'days' ? t('mock.inDays', { n }) : unit === 'hours' ? t('mock.inHours', { n }) : t('mock.inMinutes', { n });
}

/** "1:05:09" or "48:10". */
export function clockWords(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${two(m)}:${two(s % 60)}`;
}

/** 1st, 2nd, 3rd, 4th … and 1er, 2e in French. */
export function placeSuffix(n: number, language: 'en' | 'fr'): string {
  if (language === 'fr') return n === 1 ? 'er' : 'e';
  if (n % 100 > 10 && n % 100 < 14) return 'th';
  return ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
}
