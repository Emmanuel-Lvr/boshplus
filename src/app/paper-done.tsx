import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { QuietLink, SoftFoot, SoftState, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { BookCover, coverFor, Plank, Seal, Thud, wood } from '@/components/library/Booklet';
import { questionName } from '@/components/library/QuestionSheets';
import { Moves } from '@/components/onboarding/introMotion';
import { recallPaper } from '@/exam-centre/catalogue';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { openTutorWith } from '@/lib/tutor-handoff';
import { shortTitle } from '@/library/shelf';
import { useLibraryActions } from '@/library/useLibraryActions';
import { spoken, ticked, usePaperWork, useWorkOf } from '@/library/work';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

/**
 * A finished past paper: the gold stamp lands on its cover, then the student says which questions were hard. Nobody marks
 * these papers, so there is no score, only what they did, how long it took, and Ollie for the hard ones.
 */

/** Questions handed to Ollie in one message. */
const HANDED = 6;

export default function PaperDoneScreen() {
  const t = useT();
  const p = kp();
  const s = soft();
  const w = wood();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((x) => x.language);
  const { id, fresh } = useLocalSearchParams<{ id?: string; fresh?: string }>();
  const path = useAcademicProfile().path;
  const actions = useLibraryActions(path);
  const paper = (id ? actions.localById.get(id)?.paper : undefined) ?? recallPaper(id);
  const work = useWorkOf(id);
  const toggleHard = usePaperWork((x) => x.toggleHard);
  const landing = fresh === '1';
  const [hit, setHit] = useState(0);
  const [today] = useState(() => new Date().toDateString());

  useEffect(() => {
    if (!landing) return;
    const timer = setTimeout(() => {
      setHit(1);
      haptic.success();
      playEvent('action.saved');
    }, 620);
    return () => clearTimeout(timer);
  }, [landing]);

  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));
  const shelf = () => router.navigate('/paper-library');
  if (!paper || !work.doneAt) {
    return (
      <Screen tabBar={false} background={s.page} bottomPad={24}>
        <TitleRow title={t('done.title')} onBack={back} label={t('qr.back')} />
        <View style={{ paddingHorizontal: 16 }}>
          {actions.local.ready ? (
            <SoftState image={images.thinking} title={t('done.none')}>
              <Btn tone="violet" label={t('book.toShelf')} onPress={shelf} />
            </SoftState>
          ) : null}
        </View>
      </Screen>
    );
  }

  const { questions, hard } = work;
  const picked = questions.filter((q) => hard.includes(q.key));
  const date = new Date(work.doneAt);
  const facts: [string, string][] = [
    ...(questions.length ? [[`${ticked(work)} / ${questions.length}`, t('done.questions')] as [string, string]] : []),
    ...(work.took !== null ? [[spoken(work.took), t('done.time')] as [string, string]] : []),
    [date.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' }), date.toDateString() === today ? t('done.today') : String(date.getFullYear())],
  ];
  const practise = () => openTutorWith(`${t('done.hand', { paper: shortTitle(paper) })}\n\n${picked.slice(0, HANDED).map((q) => `${questionName(q, t)}: ${q.text}`).join('\n\n')}`);

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      topColor={w.back}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 2 }}>
          {questions.length ? (
            <>
              <Btn tone="gold" label={picked.length ? (picked.length === 1 ? t('done.practiseOne') : t('done.practise', { n: Math.min(picked.length, HANDED) })) : t('done.happy')} onPress={picked.length ? practise : shelf} />
              {picked.length ? <QuietLink label={t('done.shelf')} onPress={shelf} /> : null}
            </>
          ) : (
            <Btn tone="gold" label={t('done.shelf')} onPress={shelf} />
          )}
        </SoftFoot>
      }
    >
      <View style={{ marginTop: -insets.top, paddingTop: insets.top, backgroundColor: w.back }}>
        <TitleRow title={t('done.title')} onBack={back} label={t('qr.back')} />
        <View accessible accessibilityLabel={t('done.stampA11y')} style={{ height: 256, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 14 }}>
          <Thud at={hit} style={{ marginBottom: 6 }}>
            <BookCover {...coverFor(paper)} width={180} height={230} />
            {landing ? (
              <Moves frames={{ y: [-120, -120, 0], scale: [2.2, 2.2, 1], rotate: [30, 30, 0], opacity: [0, 0, 1] }} at={[0, 0.02, 1]} delay={340} duration={280} ease="in" style={{ position: 'absolute', right: -34, top: -14 }}>
                <Seal size={102} />
              </Moves>
            ) : (
              <View style={{ position: 'absolute', right: -34, top: -14 }}>
                <Seal size={102} />
              </View>
            )}
          </Thud>
          <Moves frames={{ y: [0, -16, 0, -16, 0] }} trigger={landing ? hit : 0} duration={1000} ease="inOut" origin="bottom">
            <Image source={images.done} contentFit="contain" style={{ width: 116, height: 156 }} accessible={false} accessibilityIgnoresInvertColors />
          </Moves>
        </View>
      </View>
      <Plank square />
      <View style={{ paddingHorizontal: 16, paddingTop: 20, gap: 18 }}>
        <T size={20} lh={26} w="900" center accessibilityRole="header">
          {shortTitle(paper)}
        </T>
        <Row top>
          {facts.map(([a, b]) => (
            <View key={b} accessible style={{ flex: 1, alignItems: 'center' }}>
              <T size={20} lh={26} w="900" center maxFontSizeMultiplier={1.3} style={{ fontVariant: ['tabular-nums'] }}>
                {a}
              </T>
              <T size={14} lh={19} w="700" center color={p.sub}>
                {b}
              </T>
            </View>
          ))}
        </Row>
        {questions.length ? (
          <SoftCard style={{ gap: 4 }}>
            <T size={19} lh={24} w="900" accessibilityRole="header">
              {t('done.hard')}
            </T>
            <T lh={21} w="700" color={p.sub}>
              {t('done.honest')}
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
              {questions.map((q, i) => {
                const on = hard.includes(q.key);
                return (
                  <Pressable
                    key={q.key}
                    accessibilityRole="checkbox"
                    accessibilityLabel={questionName(q, t)}
                    accessibilityState={{ checked: on }}
                    onPress={() => {
                      haptic.select();
                      toggleHard(paper.id, q.key);
                    }}
                    style={{ minWidth: 50 }}
                  >
                    <View style={{ height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: on ? '#e11d48' : s.track }}>
                      <T size={18} lh={23} w="900" color={on ? '#ffffff' : s.ink} maxFontSizeMultiplier={1.2} numberOfLines={1}>
                        {q.number ?? i + 1}
                      </T>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </SoftCard>
        ) : null}
      </View>
    </Screen>
  );
}
