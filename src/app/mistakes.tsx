import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { MistakeCard } from '@/components/game/MistakeCard';
import { Btn, Col, Foot, KPill, Rise, Row, T } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { OllieBubble, SoftChip, TitleRow } from '@/components/kit/SoftParts';
import { CalmScreen } from '@/components/layout/CalmScreen';
import { Screen } from '@/components/layout/Screen';
import { showMoment } from '@/components/moments/host';
import { useMayPlay } from '@/components/moments/kit';
import { PopIn } from '@/components/ui/motion';
import { prioritise, resolveMistakes, REVIEW_BATCH } from '@/data/mistakes';
import { weakSpotsPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useAcademicPath } from '@/store/academic';
import { useMistakesStore, type ReviewSummary } from '@/store/mistakes';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

/** After this many cards Ollie offers to look for the pattern, so a long pile does not bury him. */
const BUBBLE_AFTER = 2;

/** The big card at the top (canvas "BoshPlus Mistakes + Revision redesign"): how many are left, or what was just fixed. */
function PileTicket({ count, review, name }: { count: number; review: ReviewSummary | null; name: string }) {
  const t = useT();
  const won = !!review && review.fixed > 0;
  const line = won ? [name ? t('ms.niceName', { name }) : t('ms.nice'), count === 1 ? t('ms.leftOne') : t('ms.leftMany', { n: count })].join('\n') : review ? t('ms.noneFixed') : t('ms.leaves');
  return (
    <Rise>
      <View style={{ paddingTop: 14, paddingLeft: 18, paddingRight: 10, borderRadius: 24, flexDirection: 'row', alignItems: 'flex-end', gap: 8, backgroundColor: won ? '#11803c' : '#7c4dff', marginBottom: 5, boxShadow: `0 5px 0 0 ${won ? '#0a5c2a' : '#5a2fd6'}` }}>
        <Col gap={4} f1 style={{ paddingBottom: 16 }}>
          <Row gap={8} wrap accessible accessibilityRole="header" accessibilityLabel={won ? t('ms.fixedOf', { fixed: review.fixed, total: review.total }) : t('ms.toFix', { n: count })} style={{ alignItems: 'baseline' }}>
            <T size={44} lh={50} w="900" color="#ffffff" maxFontSizeMultiplier={1.1}>
              {won ? review.fixed : count}
            </T>
            <T size={20} lh={26} w="900" color="#ffffff">
              {won ? t('ms.ofFixed', { n: review.total }) : t('ms.toFixWord')}
            </T>
          </Row>
          <T lh={21} w="700" color="#ffffff">
            {line}
          </T>
          {won ? <KPill xp icon="bolt" label={t('qz.xpGain', { xp: review.fixed * 10 })} style={{ marginTop: 6 }} /> : null}
        </Col>
        <PopIn delay={120}>
          <Image source={won ? images.celebrate : images.thinking} contentFit="contain" style={{ width: won ? 112 : 98, height: won ? 112 : 98 }} accessible={false} accessibilityIgnoresInvertColors />
        </PopIn>
      </View>
    </Rise>
  );
}

export default function MistakesScreen() {
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const path = useAcademicPath();
  const items = useMistakesStore((s) => s.items);
  const name = useUserStore((st) => st.name).trim().split(/\s+/)[0] ?? '';
  // What the last review fixed, shown on this visit only.
  const [review] = useState(() => useMistakesStore.getState().lastReview);
  const [filter, setFilter] = useState<string | null>(null);

  const all = useMemo(() => prioritise(resolveMistakes(path, items)), [path, items]);
  const bySubject = useMemo(() => {
    const map = new Map<string, { name: string; key: (typeof all)[number]['subject']['key']; count: number }>();
    for (const e of all) {
      const cur = map.get(e.subject.id);
      if (cur) cur.count += 1;
      else map.set(e.subject.id, { name: e.subject.name, key: e.subject.key, count: 1 });
    }
    return [...map.entries()];
  }, [all]);

  // If the chosen subject has no mistakes left, show everything again.
  const activeFilter = filter && bySubject.some(([id]) => id === filter) ? filter : null;
  const visible = activeFilter ? all.filter((e) => e.subject.id === activeFilter) : all;
  const batch = Math.min(REVIEW_BATCH, visible.length);

  // Back from a review that fixed something: the "mistake fixed" moment (canvas "BoshPlus more app moments", board 2) plays
  // once over this screen.
  const mayPlay = useMayPlay();
  useEffect(() => {
    if (!review) return;
    useMistakesStore.getState().setLastReview(null);
    if (!review.example || review.fixed === 0) return;
    if (!mayPlay) return;
    const rest = all.slice(0, 2).map((e) => ({ subject: e.subject.name, question: e.question.prompt, was: e.question.options[e.mistake.lastPicked] ?? '–' }));
    showMoment({ kind: 'mistake', props: { fixed: { subject: review.example.subject, question: review.example.question, was: review.example.was }, now: review.example.now, rest, before: all.length + review.fixed, after: all.length } });
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startReview = () => {
    router.push({ pathname: '/quiz', params: { mode: 'mistakes', ...(activeFilter ? { subject: activeFilter } : {}) } });
  };

  // The few most-missed questions of the chosen subject (or of everything), handed to the tutor to find the pattern.
  const coach = () =>
    openTutorWith(
      weakSpotsPrompt(
        visible.slice(0, 4).map((e) => ({ question: e.question, picked: e.mistake.lastPicked })),
        activeFilter ? (visible[0]?.subject.name ?? null) : null,
        language,
      ),
    );

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (all.length === 0) {
    return (
      <CalmScreen
        title={t('ms.title')}
        onBack={back}
        image={images.celebrate}
        heading={t('ms.emptyTitle')}
        body={t('ms.emptyBody')}
        extra={review && review.fixed > 0 ? <KPill xp lg icon="bolt" label={t('qz.xpGain', { xp: review.fixed * 10 })} /> : undefined}
        primary={{ label: t('ms.emptyCta'), onPress: () => router.replace('/past-questions') }}
        secondary={{ label: t('rv.backPractice'), onPress: () => router.replace('/(tabs)/practice') }}
      />
    );
  }

  const s = soft();
  const bubble = (
    <OllieBubble
      avatar={<Image source={images.tutorAvatar} contentFit="cover" style={{ width: 50, height: 50, borderRadius: 25 }} accessible={false} accessibilityIgnoresInvertColors />}
      title={t('mistakes.coach')}
      body={t('ms.coachBody')}
      onPress={coach}
    />
  );
  return (
    <Screen
      tabBar={false}
      background={s.page}
      bottomPad={24}
      footerBackground={s.page}
      footerShadow="none"
      footer={
        <Foot style={{ backgroundColor: s.page, borderTopColor: s.lip }}>
          <Btn tone="gold" label={t(review ? 'ms.fixMore' : 'ms.fixNow', { n: batch, xp: batch * 10 })} trailingIcon="arrow_forward" onPress={startReview} />
        </Foot>
      }
    >
      <TitleRow title={t('ms.title')} onBack={back} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <PileTicket count={all.length} review={review} name={name} />

        {bySubject.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            <SoftChip label={t('ms.all', { n: all.length })} on={activeFilter === null} onPress={() => setFilter(null)} />
            {bySubject.map(([id, x]) => (
              <SoftChip key={id} label={`${x.name} ${x.count}`} art={subjectArt(id)} on={activeFilter === id} onPress={() => setFilter(id)} />
            ))}
          </ScrollView>
        ) : null}

        {visible.slice(0, BUBBLE_AFTER).map((e) => (
          <MistakeCard key={e.mistake.key} entry={e} />
        ))}
        {bubble}
        {visible.slice(BUBBLE_AFTER).map((e) => (
          <MistakeCard key={e.mistake.key} entry={e} />
        ))}
      </View>
    </Screen>
  );
}
