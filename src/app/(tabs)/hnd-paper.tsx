import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { images } from '@/assets';
import { RowCard, SoftRow, softPage } from '@/components/exam-centre/ExamParts';
import { QuestionCard, SkeletonCards, StateCard } from '@/components/hnd/HndUi';
import { PdfSheet, type SheetMode } from '@/components/hnd/PdfSheet';
import { PickFoot } from '@/components/hnd/PickTray';
import { Col, KPill, Row, T, kp } from '@/components/kit';
import { RoundBtn, SoftCard, TopRow } from '@/components/kit/SoftParts';
import { SmallCover } from '@/components/library/Booklet';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { coverOf } from '@/library/shelf';
import { Screen } from '@/components/layout/Screen';
import { hndApi, type HndPaperDetail, type HndQuestion } from '@/hnd/api';
import { MAX_CHOSEN, toChosen, useHndSelection } from '@/hnd/selection';
import { t as tNow, useT, type Translate } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { usePremium } from '@/premium/store';

/**
 * One typed HND paper (canvas "BoshPlus Past Papers redesign", board "Choosing typed questions"): what the paper says about
 * itself, then every section and question, chosen with a tap for the student's own paper. A hidden tab, so the tab bar stays.
 * Everything shown here comes from the paper itself.
 */

function Spec({ label, value }: { label: string; value: string | null }) {
  const p = kp();
  if (!value) return null;
  return (
    <Row gap={10} top>
      <T size={14} lh={20} w="700" color={p.sub} style={{ width: 104 }}>
        {label}
      </T>
      <T size={14} lh={20} w="800" style={{ flex: 1 }}>
        {value}
      </T>
    </Row>
  );
}

/** "2025 Session", whether the paper printed the session with the year or not. */
function sessionLine(p: { session: string | null; year: number | null }, t: Translate): string | null {
  if (p.session) return p.year && !p.session.includes(String(p.year)) ? `${p.session} ${p.year}` : p.session;
  return p.year ? t('hnd.session', { year: p.year }) : null;
}

/** A section heading's text beside its label pill, without repeating the label or the marks the title already has. */
function sectionText(sec: { label: string; title: string | null; marks: number | null }, t: Translate): string {
  const label = sec.label.replace(/[:\s]+$/, '');
  let title = (sec.title ?? '').trim();
  if (title.toLowerCase().startsWith(label.toLowerCase())) title = title.slice(label.length).replace(/^[\s:.\-–]+/, '');
  if (sec.marks != null && !/mark/i.test(title)) title = `${title}${title ? ' ' : ''}${sec.marks === 1 ? t('hnd.markOne', { n: 1 }) : t('hnd.marks', { n: sec.marks })}`;
  return title;
}

export default function HndPaperScreen() {
  const router = useRouter();
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const premium = usePremium();
  const [loaded, setLoaded] = useState<{ id: string; data: HndPaperDetail | null; error: string | null } | null>(null);
  const [retry, setRetry] = useState(0);
  const [sheet, setSheet] = useState<{ mode: SheetMode; n: number } | null>(null);
  const chosen = useHndSelection((s) => s.chosen);
  const toggle = useHndSelection((s) => s.toggle);

  const key = `${id}#${retry}`;
  useEffect(() => {
    if (!id) return;
    let live = true;
    hndApi.paper(id).then(
      (data) => live && setLoaded({ id: key, data, error: null }),
      (e) => live && setLoaded({ id: key, data: null, error: e instanceof Error ? e.message : tNow('hnd.loadPaperFailed') }),
    );
    return () => {
      live = false;
    };
  }, [id, key]);

  const ready = loaded?.id === key ? loaded : null;
  const d = ready?.data ?? null;
  const p = d?.paper;

  const tick = (q: HndQuestion) => {
    haptic.select();
    if (!toggle(toChosen(q, { subject: p?.subject ?? null, year: p?.year ?? null }))) Alert.alert(t('hnd.title'), t('hnd.max', { n: MAX_CHOSEN }));
  };

  const kitp = kp();
  return (
    <Screen
      bottomPad={24}
      {...softPage()}
      footer={
        chosen.length ? (
          <PickFoot count={chosen.length} onMake={() => router.push('/my-paper')} />
        ) : undefined
      }
    >
      <TopRow>
        <RoundBtn icon="arrow_back" label={t('qr.back')} onPress={() => (router.canGoBack() ? router.back() : router.navigate('/hnd-papers'))} />
        <T k="h3" size={20} lh={26} w="900" center style={{ flex: 1 }}>
          {t('pick.title')}
        </T>
        <RoundBtn icon="search" label={t('hnd.searchA11y')} onPress={() => router.push('/hnd-papers')} />
      </TopRow>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        {/* Opened without a paper (a stale link): say so rather than loading forever. */}
        {!id ? <StateCard image={images.search} title={t('hnd.notFound')} action={t('hnd.seeAll')} onAction={() => router.navigate('/hnd-papers')} /> : null}
        {id && !ready ? <SkeletonCards /> : null}
        {ready && !d ? <StateCard image={images.offline} title={ready.error ?? t('hnd.unavailable')} action={t('library.tryAgain')} onAction={() => setRetry((n) => n + 1)} /> : null}

        {p && d ? (
          <>
            <Row gap={14}>
              <SmallCover colour={coverOf(p.subject)} foot={p.year ? String(p.year) : ''} subject={p.subject} />
              <Col f1 gap={3}>
                <T size={19} lh={24} w="900" accessibilityRole="header">
                  {[p.subject ?? t('hnd.paper'), p.year].filter(Boolean).join(' ')}
                </T>
                <T size={14} lh={19} w="700" color={kitp.sub}>
                  {t('pick.word')}
                </T>
              </Col>
            </Row>
            <SoftCard style={{ gap: 8, paddingVertical: 14 }}>
              <Spec label={t('hnd.spec.paper')} value={[p.subject, p.subjectCode ? `(${p.subjectCode})` : null].filter(Boolean).join(' ') || null} />
              <Spec label={t('hnd.spec.specialty')} value={p.specialty} />
              <Spec label={t('pick.session')} value={sessionLine(p, t)} />
              <Spec label={t('hnd.spec.time')} value={p.duration} />
              <Spec label={t('hnd.spec.credit')} value={p.credit} />
              {p.instructions.length ? (
                <T size={14} lh={20} w="700" color={kitp.sub}>
                  <T size={14} lh={20} w="900">
                    {t('hnd.instructions')}{' '}
                  </T>
                  {p.instructions.join(' ')}
                </T>
              ) : null}
            </SoftCard>
            <RowCard>
              <SoftRow first pic={<ArtIcon name={premium ? 'premium-download' : 'ui-crown'} size={40} />} title={t('pick.whole')} sub={premium ? t('pick.wholeBody') : t('pick.wholePremium')} onPress={() => setSheet({ mode: { kind: 'original', examId: p.id, title: `HND ${p.year ?? ''} ${p.subject ?? t('hnd.paper')}`.trim() }, n: Date.now() })} />
            </RowCard>
            <T size={17} lh={22} w="900" accessibilityRole="header" style={{ marginTop: 4 }}>
              {t('pick.tap')}
            </T>

            {d.questions.map((q, i) => {
              const startsSection = q.sectionId && d.questions.findIndex((x) => x.sectionId === q.sectionId) === i;
              const sec = startsSection ? p.sections.find((s) => s.id === q.sectionId) : undefined;
              return (
                <Col key={q.id} gap={10}>
                  {sec ? (
                    <Row gap={8} style={{ marginTop: 6 }}>
                      <KPill tone="violet" label={sec.label.replace(/[:\s]+$/, '')} upper />
                      {sectionText(sec, t) ? (
                        <T k="lbl" numberOfLines={2} style={{ flex: 1, textTransform: 'uppercase' }}>
                          {sectionText(sec, t)}
                        </T>
                      ) : null}
                    </Row>
                  ) : null}
                  <QuestionCard q={q} checked={chosen.some((c) => c.id === q.id)} onToggle={() => tick(q)} />
                </Col>
              );
            })}
          </>
        ) : null}
      </View>
      {sheet ? <PdfSheet key={sheet.n} mode={sheet.mode} onClose={() => setSheet(null)} /> : null}
    </Screen>
  );
}
