import { useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';

import { useT } from '@/i18n';
import { fullDate } from '@/lib/plain-date';
import { dateOf, hour } from '@/mock/rules';
import { useMock } from '@/mock/store';
import type { MockResult } from '@/mock/types';
import { useMockResult } from '@/mock/useMockResult';
import { useSettingsStore } from '@/store/settings';

import { MockEmpty } from './MockGate';

/** Every page after the results are out needs one paper's result: this asks for it and says plainly why there is none. */
export function ResultGate({ children }: { children: (result: MockResult) => ReactNode }) {
  const t = useT();
  const { paper } = useLocalSearchParams<{ paper?: string }>();
  const { result, outcome, retry } = useMockResult(paper);
  const day = useMock((s) => s.day);
  const language = useSettingsStore((s) => s.language);
  if (result) return children(result);
  const soon = outcome === 'not_yet' && day;
  const none = outcome === 'not_yet' || outcome === 'none';
  return <MockEmpty outcome={none ? 'unavailable' : outcome === 'ok' ? null : outcome} onRetry={retry} title={t('mock.noResult')} body={soon ? t('mock.noResultBody', { date: fullDate(dateOf(day.resultsAt), language), time: hour(day.resultsAt) }) : ''} />;
}
