import { useRouter } from 'expo-router';

import { RowCard, SoftRow, SubjectPic } from '@/components/exam-centre/ExamParts';
import { soft } from '@/components/kit/soft';
import { useT } from '@/i18n';
import { longDate } from '@/lib/plain-date';
import { dateOf, hour, phaseOf, subjectName, type SitView } from '@/mock/rules';
import { useMock } from '@/mock/store';
import type { MockDay, MockPaper } from '@/mock/types';
import { useSettingsStore } from '@/store/settings';

/** The day's papers and where each one stands; tapping one goes to the right place for that moment. */
export function PaperRows({ day, papers, sits, now }: { day: MockDay; papers: MockPaper[]; sits: Record<string, SitView>; now: number }) {
  const t = useT();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const opened = useMock((s) => s.rewarded);
  const out = now >= Date.parse(day.resultsAt);
  const date = longDate(dateOf(day.resultsAt), language);
  return (
    <RowCard>
      {papers.map((p, i) => {
        const sit = sits[p.id];
        const phase = phaseOf(p, now, sit);
        const ready = phase === 'done' && out && sit?.receivedAt != null;
        const sub =
          phase === 'before' ? t('mock.stBefore', { time: hour(p.startsAt) })
          : phase === 'waiting' || phase === 'doors' ? t('mock.stOpen')
          : phase === 'closed' ? t('mock.stClosed')
          : phase === 'sitting' ? t('mock.stSitting')
          : phase === 'missed' ? t('mock.stMissed')
          : ready ? t('mock.stResult')
          : sit?.receivedAt ? t('mock.stIn', { date })
          : t('mock.stSending');
        const params = { paper: p.id };
        const go = () => {
          if (phase === 'sitting') router.push({ pathname: '/mock-paper', params });
          else if (ready) router.push({ pathname: opened.includes(p.id) ? '/mock-result' : '/mock-reveal', params });
          else if (phase === 'done') router.push({ pathname: '/mock-handed', params });
          else if (phase === 'before') router.push('/mock-ready');
          else router.push({ pathname: '/mock-wait', params });
        };
        return <SoftRow key={p.id} first={i === 0} pic={<SubjectPic subjectId={p.subjectId} name={p.subject} size={42} />} title={subjectName(p, language)} sub={sub} subColor={ready || phase === 'doors' || phase === 'waiting' ? soft().doneInk : undefined} onPress={go} />;
      })}
    </RowCard>
  );
}
