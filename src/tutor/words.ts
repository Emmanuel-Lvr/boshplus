import { t as now, translate, type StringKey, type Translate } from '@/i18n';
import type { BlockWords } from '@/lib/tutor-blocks';
import { useSettingsStore } from '@/store/settings';

/** The words around a lesson block written out as text (Copy, Listen, revision cards), in the student's language. */
export const blockWords = (t: Translate): BlockWords => ({
  quickCheck: t('tc.its.named', { thing: t('tc.qz.title'), title: '' }).trimEnd(),
  diagramTitle: (name) => t(`tc.dg.${name}`),
  diagram: t('tc.tx.diagram'),
  part: (part) => t(`tc.pt.${part}` as StringKey).toLowerCase(),
  graph: t('tc.gr.title'),
  chart: t('tc.gr.chart'),
  sim: (model) => t('tc.tx.sim', { name: t(`tc.simName.${model}`) }),
  model3d: (model, title) => t('tc.tx.model', { name: title ?? t(`tc.tx.model.${model}`) }),
  keyWords: t('tc.tx.words'),
  recap: (n) => t('tc.tx.recap', { n }),
});

/** Sentences the server sends about Ollie and voice questions. It writes them in English, so they are matched by it. */
const SERVER_SAYS: StringKey[] = [
  'tc.er.server',
  'tc.er.card',
  'tc.er.noCard',
  'tc.er.away',
  'tc.er.empty',
  'tc.er.slow',
  'tc.er.daily',
  'tc.er.busyDay',
  'tc.er.busy',
  'tc.er.books',
  'tc.er.booksNet',
  'tc.er.voiceOff',
  'tc.er.voiceNote',
  'tc.er.voiceLimit',
  'tc.er.voiceBusy',
  'tc.er.voiceListen',
];

/** What the server said went wrong, in the student's language; in French, a sentence we do not know becomes `fallback`. */
export function serverSaid(message: string | undefined, fallback: StringKey = 'tc.er.server'): string {
  if (!message) return now(fallback);
  const known = SERVER_SAYS.find((k) => translate('en', k) === message);
  if (known) return now(known);
  return useSettingsStore.getState().language === 'fr' ? now(fallback) : message;
}
