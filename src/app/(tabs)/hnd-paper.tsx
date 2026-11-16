import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { images } from '@/assets';
import { QuestionCard, SelectionBar, SkeletonCards, StateCard } from '@/components/hnd/HndUi';
import { PdfSheet, type SheetMode } from '@/components/hnd/PdfSheet';
import { Btn, Col, Hdr, KCard, KPill, Ms, Note, Row, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { hndApi, type HndPaperDetail, type HndQuestion } from '@/hnd/api';
import { MAX_CHOSEN, paperCount, toChosen, useHndSelection } from '@/hnd/selection';
import { t as tNow, useT, type Translate } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { usePremium } from '@/premium/store';

/**
 * One HND paper (Stitch "Paper Detail"): an exam-cover card, the download button, then every section and question
 * with a tick box for the student's own revision PDF. A hidden tab, so the app's tab bar stays (Papers).
 * Left out of the Stitch design on purpose: "Verified Syllabus Archive", "MINESUP / DDE", "Official Re-typeset Paper",
 * the share/info buttons and the made-up instructions; everything shown here comes from the paper itself.
 */

function Spec({ label, value, icon }: { label: string; value: string | null; icon?: string }) {
  const p = kp();
  if (!value) return null;
  return (
    <View style={{ flexBasis: '46%', flexGrow: 1, minWidth: 0 }}>
      <T k="tag" color={p.sub}>
        {label}
      </T>
      <Row gap={4}>
        {icon ? <Ms name={icon} size={15} color={icon === 'star' ? p.goldInk : p.primary} /> : null}
        <T k="sm" w="700" numberOfLines={2} style={{ flex: 1 }}>
          {value}
        </T>
      </Row>
    </View>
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
  const clear = useHndSelection((s) => s.clear);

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
    <Screen bottomPad={24} footer={chosen.length ? <SelectionBar count={chosen.length} papers={paperCount(chosen)} onClear={clear} onMake={() => setSheet({ mode: { kind: 'builder' }, n: Date.now() })} /> : undefined}>
      <Hdr
        inset={false}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/hnd-papers'))}
        right={
          <Col f1 style={{ paddingLeft: 4 }}>
            <T k="h3" numberOfLines={1}>
              {p ? `HND ${p.year ?? ''} · ${p.subject ?? t('hnd.paper')}` : t('hnd.paperTitle')}
            </T>
            <T k="tag" color={kitp.sub} numberOfLines={1}>
              {p?.specialty ?? t('hnd.subtitle')}
            </T>
          </Col>
        }
      />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        {/* Opened without a paper (a stale link): say so rather than loading forever. */}
        {!id ? <StateCard image={images.thinking} title={t('hnd.notFound')} action={t('hnd.seeAll')} onAction={() => router.navigate('/hnd-papers')} /> : null}
        {id && !ready ? <SkeletonCards /> : null}
        {ready && !d ? <StateCard image={images.offline} title={ready.error ?? t('hnd.unavailable')} action={t('library.tryAgain')} onAction={() => setRetry((n) => n + 1)} /> : null}

        {p && d ? (
          <>
            <KCard style={{ gap: 12 }}>
              <Col gap={4} style={{ alignItems: 'center' }}>
                {p.authority ? (
                  <T k="tag" center color={kitp.sub} numberOfLines={3}>
                    {p.authority}
                  </T>
                ) : null}
                <T k="h3" center>
                  {p.title ?? t('hnd.examTitle')}
                </T>
                {sessionLine(p, t) ? (
                  <T k="lbl" color={kitp.primary}>
                    {sessionLine(p, t)}
                  </T>
                ) : null}
              </Col>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12, borderRadius: 16, backgroundColor: kitp.halo }}>
                <Spec label={t('hnd.spec.specialty')} value={p.specialty} />
                <Spec label={t('hnd.spec.paper')} value={[p.subject, p.subjectCode ? `(${p.subjectCode})` : null].filter(Boolean).join(' ') || null} />
                <Spec label={t('hnd.spec.time')} value={p.duration} icon="schedule" />
                <Spec label={t('hnd.spec.credit')} value={p.credit} icon="star" />
              </View>
              {p.instructions.length ? (
                <Note icon="campaign" iconColor={kitp.violetInk} style={{ backgroundColor: kitp.violetBg }}>
                  <T k="sm" color={kitp.violetInk}>
                    <T k="sm" w="900" color={kitp.violetInk}>
                      {t('hnd.instructions')}{' '}
                    </T>
                    {p.instructions.join(' ')}
                  </T>
                </Note>
              ) : null}
              <Col gap={6}>
                <Btn icon="download" label={t('hnd.downloadOriginal')} onPress={() => setSheet({ mode: { kind: 'original', examId: p.id, title: `HND ${p.year ?? ''} ${p.subject ?? t('hnd.paper')}`.trim() }, n: Date.now() })} />
                <T k="sm" center color={kitp.sub}>
                  {premium ? '' : `${t('profile.premium')} · `}
                  {t('hnd.retypeset')}
                </T>
              </Col>
            </KCard>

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
