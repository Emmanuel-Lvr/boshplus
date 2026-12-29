import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, Toggle, kp } from '@/components/kit';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { DayRuler } from '@/components/mock/DayRuler';
import { CalTile } from '@/components/mock/MockArt';
import { MockEmpty } from '@/components/mock/MockGate';
import { PaperRows } from '@/components/mock/PaperRows';
import { Rise } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { fullDate } from '@/lib/plain-date';
import { mockApi } from '@/mock/api';
import { syncMockReminders } from '@/mock/reminders';
import { canBook, clash, dateOf, endsAt, hour, type SitView } from '@/mock/rules';
import type { MockDay } from '@/mock/types';
import { useMockDay } from '@/mock/useMockDay';
import { ensureReminderPermission } from '@/reminders';
import { useSettingsStore } from '@/store/settings';

/** "Plan your exam day": choose the papers to sit, and book a desk. Afterwards, the same papers without a rank. */
export default function MockDayScreen() {
  const { day, sits, now, outcome, refresh } = useMockDay();
  return day ? <Plan key={day.id} day={day} sits={sits} now={now} refresh={refresh} /> : <MockEmpty outcome={outcome} onRetry={() => void refresh()} />;
}

function Plan({ day, sits, now, refresh }: { day: MockDay; sits: Record<string, SitView>; now: number; refresh: () => Promise<unknown> }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const language = useSettingsStore((s) => s.language);
  const [chosen, setChosen] = useState<string[]>(() => day.seat?.papers ?? []);
  const [showName, setShowName] = useState(day.seat?.showName ?? false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const open = day.papers.some((x) => canBook(x, now));
  const mine = day.papers.filter((x) => chosen.includes(x.id));
  const results = { date: fullDate(dateOf(day.resultsAt), language), time: hour(day.resultsAt) };
  const n = day.papers[0].questions;
  const same = day.papers.every((x) => x.questions === n);
  const done = mine.length ? hour(Math.max(...mine.map(endsAt))) : '';
  const head = !open ? t('mock.cardOver') : mine.length === 0 ? t('mock.choose') : mine.length === 1 ? t('mock.onePaper', { time: done }) : t('mock.nPapers', { n: mine.length, time: done });

  const toggle = (id: string) => {
    setFailed(false);
    const paper = day.papers.find((x) => x.id === id)!;
    setChosen((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list.filter((o) => !clash(paper, day.papers.find((x) => x.id === o)!)), id]));
  };
  const book = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await mockApi.book(day.id, mine.map((x) => x.id), showName);
      await refresh();
      // The moment to ask: the seat is booked, and the reminders are for it.
      void ensureReminderPermission().then(() => syncMockReminders());
      router.replace({ pathname: '/mock-seat', params: { fresh: '1' } });
    } catch {
      setFailed(true);
      setBusy(false);
      void refresh();
    }
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/past-questions'));

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        open ? (
          <SoftFoot>
            {failed ? (
              <T size={14} lh={20} w="700" center color={p.roseInk} accessibilityLiveRegion="polite">
                {t('mock.failed')}
              </T>
            ) : null}
            <Btn tone="gold" disabled={mine.length === 0 || busy} label={mine.length === 0 ? t('mock.chooseFirst') : day.seat ? t('mock.saveChanges') : mine.length === 1 ? t('mock.bookOne') : t('mock.bookN', { n: mine.length })} onPress={() => void book()} />
          </SoftFoot>
        ) : undefined
      }
    >
      <TitleRow title={t('mock.title')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Rise>
          <Row gap={14} style={{ padding: 14, borderRadius: 24, backgroundColor: '#7c4dff', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6' }}>
            <CalTile day={day.day} language={language} size={78} />
            <View style={{ flex: 1, minWidth: 0 }} accessibilityLiveRegion="polite">
              <T size={20} lh={26} w="900" color="#ffffff">
                {head}
              </T>
              <T size={15} lh={21} w="700" color="#ffffff" style={{ marginTop: 3 }}>
                {!open ? t('mock.cardOverBody') : same ? t('mock.sizeLine', { n, ...results }) : t('mock.resultsLine', results)}
              </T>
            </View>
          </Row>
        </Rise>
        {open ? (
          <>
            <DayRuler papers={day.papers} chosen={chosen} locked={Object.keys(sits)} now={now} onToggle={toggle} />
            <SoftCard style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
              <Row gap={12}>
                <View style={{ flex: 1 }}>
                  <T size={16} lh={21} w="900">
                    {t('mock.nameSwitch')}
                  </T>
                  <T size={14} lh={19} w="600" color={p.sub}>
                    {showName ? t('mock.nameOn') : t('mock.nameOff')}
                  </T>
                </View>
                <Toggle on={showName} onChange={setShowName} label={t('mock.nameSwitch')} />
              </Row>
            </SoftCard>
          </>
        ) : (
          <PaperRows day={day} papers={day.papers} sits={sits} now={now} />
        )}
        <T size={14} lh={19} w="700" center color={p.sub}>
          {day.path === 'GCE_AL' || day.path === 'GCE_OL' ? t('mock.checked') : t('mock.checkedOther')}
        </T>
      </View>
    </Screen>
  );
}
