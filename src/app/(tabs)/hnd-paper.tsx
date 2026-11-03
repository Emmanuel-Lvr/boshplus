import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { images } from '@/assets';
import { HndHeader, QuestionCard, SelectionBar, SkeletonCards, StateCard } from '@/components/hnd/HndUi';
import { PdfSheet, type SheetMode } from '@/components/hnd/PdfSheet';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { hndApi, type HndPaperDetail, type HndQuestion } from '@/hnd/api';
import { MAX_CHOSEN, paperCount, toChosen, useHndSelection } from '@/hnd/selection';
import { t as tNow, useT, type Translate } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { usePremium } from '@/premium/store';
import { colors } from '@/theme';

/**
 * One HND paper (Stitch "Paper Detail"): an exam-cover card, the download button, then every section and question
 * with a tick box for the student's own revision PDF. A hidden tab, so the app's tab bar stays (Papers).
 * Left out of the Stitch design on purpose: "Verified Syllabus Archive", "MINESUP / DDE", "Official Re-typeset Paper",
 * the share/info buttons and the made-up instructions; everything shown here comes from the paper itself.
 */

function Spec({ label, value, icon }: { label: string; value: string | null; icon?: string }) {
  if (!value) return null;
  return (
    <View className="min-w-0 basis-[46%] grow">
      <Text variant="label-sm" className="uppercase text-on-surface-variant">
        {label}
      </Text>
      <View className="flex-row items-center gap-1">
        {icon ? <Icon name={icon} size={15} color={icon === 'grade' ? colors.secondary : colors.primary} /> : null}
        <Text variant="body-sm" weight="700" className="min-w-0 flex-1 text-on-surface" numberOfLines={2}>
          {value}
        </Text>
      </View>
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

  return (
    <Screen
      headerPadding={16}
      header={<HndHeader title={p ? `HND ${p.year ?? ''} · ${p.subject ?? t('hnd.paper')}` : t('hnd.paperTitle')} subtitle={p?.specialty ?? t('hnd.subtitle')} onBack={() => (router.canGoBack() ? router.back() : router.navigate('/hnd-papers'))} />}
      overlay={chosen.length ? <SelectionBar count={chosen.length} papers={paperCount(chosen)} onClear={clear} onMake={() => setSheet({ mode: { kind: 'builder' }, n: Date.now() })} /> : undefined}
      bottomPad={chosen.length ? 110 : 24}
    >
      <View className="gap-space-md px-margin pb-space-md pt-space-sm">
        {/* Opened without a paper (a stale link): say so rather than loading forever. */}
        {!id ? <StateCard image={images.thinking} title={t('hnd.notFound')} action={t('hnd.seeAll')} onAction={() => router.navigate('/hnd-papers')} /> : null}
        {id && !ready ? <SkeletonCards /> : null}
        {ready && !d ? <StateCard image={images.offline} title={ready.error ?? t('hnd.unavailable')} action={t('library.tryAgain')} onAction={() => setRetry((n) => n + 1)} /> : null}

        {p && d ? (
          <>
            <View className="overflow-hidden rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: '0 4px 0 0 #e2dfff' }}>
              <View className="absolute -right-6 -top-6 h-28 w-28 items-center justify-center rounded-full bg-surface-container-low" style={{ opacity: 0.6 }}>
                <Icon name="school" size={64} color={colors['surface-container-highest']} />
              </View>
              <View className="items-center pb-space-sm">
                {p.authority ? (
                  <Text variant="label-sm" className="text-center uppercase tracking-widest text-on-surface-variant" numberOfLines={3}>
                    {p.authority}
                  </Text>
                ) : null}
                <View className="my-1 h-0.5 w-12 rounded-full bg-primary-fixed" />
                <Text variant="headline-sm" className="mt-space-xs text-center">
                  {p.title ?? t('hnd.examTitle')}
                </Text>
                {sessionLine(p, t) ? (
                  <Text variant="label-md" className="mt-0.5 text-primary">
                    {sessionLine(p, t)}
                  </Text>
                ) : null}
              </View>
              <View className="mt-space-sm flex-row flex-wrap gap-x-space-sm gap-y-2 rounded-lg bg-surface-container-low p-space-sm">
                <Spec label={t('hnd.spec.specialty')} value={p.specialty} />
                <Spec label={t('hnd.spec.paper')} value={[p.subject, p.subjectCode ? `(${p.subjectCode})` : null].filter(Boolean).join(' ') || null} />
                <Spec label={t('hnd.spec.time')} value={p.duration} icon="schedule" />
                <Spec label={t('hnd.spec.credit')} value={p.credit} icon="grade" />
              </View>
              {p.instructions.length ? (
                <View className="mt-space-sm flex-row items-start gap-space-xs rounded-lg bg-surface-container-high p-space-sm">
                  <Icon name="announcement" size={20} color={colors.tertiary} />
                  <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
                    <Text variant="body-sm" weight="700" className="text-on-surface">
                      {t('hnd.instructions')}{' '}
                    </Text>
                    {p.instructions.join(' ')}
                  </Text>
                </View>
              ) : null}
              <View className="mt-space-md gap-1.5">
                <TactileButton
                  label={t('hnd.downloadOriginal')}
                  leadingIcon="file_download"
                  onPress={() => setSheet({ mode: { kind: 'original', examId: p.id, title: `HND ${p.year ?? ''} ${p.subject ?? t('hnd.paper')}`.trim() }, n: Date.now() })}
                />
                <Text variant="body-sm" className="text-center text-on-surface-variant">
                  {premium ? '' : `${t('profile.premium')} · `}
                  {t('hnd.retypeset')}
                </Text>
              </View>
            </View>

            {d.questions.map((q, i) => {
              const startsSection = q.sectionId && d.questions.findIndex((x) => x.sectionId === q.sectionId) === i;
              const sec = startsSection ? p.sections.find((s) => s.id === q.sectionId) : undefined;
              return (
                <View key={q.id} className="gap-space-sm">
                  {sec ? (
                    <View className="mt-space-sm flex-row items-center gap-2">
                      <View className="rounded-lg bg-tertiary-fixed px-2 py-1">
                        <Text variant="label-sm" weight="800" className="uppercase text-tertiary">
                          {sec.label.replace(/[:\s]+$/, '')}
                        </Text>
                      </View>
                      {sectionText(sec, t) ? (
                        <Text variant="label-lg" weight="800" className="min-w-0 flex-1 uppercase text-on-surface">
                          {sectionText(sec, t)}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                  <QuestionCard q={q} checked={chosen.some((c) => c.id === q.id)} onToggle={() => tick(q)} />
                </View>
              );
            })}
          </>
        ) : null}
      </View>
      {sheet ? <PdfSheet key={sheet.n} mode={sheet.mode} onClose={() => setSheet(null)} /> : null}
    </Screen>
  );
}
