import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { MistakeCard } from '@/components/game/MistakeCard';
import { Btn, Chip, Col, Foot, Hdr, IconBtn, K, KCard, KPill, Ms, Note, Row, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { showMoment } from '@/components/moments/host';
import { useMayPlay } from '@/components/moments/kit';
import { PopIn } from '@/components/ui/motion';
import { prioritise, resolveMistakes, REVIEW_BATCH } from '@/data/mistakes';
import { weakSpotsPrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useAcademicPath } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useSettingsStore } from '@/store/settings';

export default function MistakesScreen() {
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const path = useAcademicPath();
  const items = useMistakesStore((s) => s.items);
  const lastReview = useMistakesStore((s) => s.lastReview);
  const setLastReview = useMistakesStore((s) => s.setLastReview);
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
    const review = useMistakesStore.getState().lastReview;
    if (!review?.example || review.played || review.fixed === 0) return;
    useMistakesStore.getState().setLastReview({ ...review, played: true });
    if (!mayPlay) return;
    const rest = all.slice(0, 2).map((e) => ({ subject: e.subject.name, question: e.question.prompt, was: e.question.options[e.mistake.lastPicked] ?? '' }));
    showMoment({ kind: 'mistake', props: { fixed: { subject: review.example.subject, question: review.example.question, was: review.example.was }, now: review.example.now, rest, before: all.length + review.fixed, after: all.length } });
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startReview = () => {
    setLastReview(null);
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

  const p = kp();
  return (
    <Screen
      tabBar={false}
      bottomPad={visible.length ? 24 : 40}
      footer={
        visible.length ? (
          <Foot>
            <Btn tone="gold" label={t('ms.fixNow', { n: batch, xp: batch * 10 })} trailingIcon="arrow_forward" onPress={startReview} />
          </Foot>
        ) : undefined
      }
    >
      <Hdr
        inset={false}
        title={t('ms.title')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        right={all.length ? <KPill lg tone="rose" label={t('ms.toFix', { n: all.length })} style={{ marginRight: 10 }} /> : undefined}
      />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        {lastReview ? (
          <Note icon={lastReview.fixed === lastReview.total ? 'verified' : 'trending_up'} iconColor={p.mintInk} style={{ backgroundColor: p.mintBg }}>
            <Row gap={8}>
              <T k="sm" color={p.mintInk} style={{ flex: 1 }}>
                <T k="sm" w="900" color={p.mintInk}>
                  {`${lastReview.fixed === lastReview.total ? t('ms.perfect') : lastReview.fixed === 0 ? t('ms.keepGoing') : t('ms.nice')} `}
                </T>
                {t('ms.fixedOf', { fixed: lastReview.fixed, total: lastReview.total })}
                {lastReview.fixed < lastReview.total ? ` ${t('ms.restStay')}` : ''}
              </T>
              <IconBtn icon="close" size={18} color={p.mintInk} label={t('ms.dismiss')} onPress={() => setLastReview(null)} />
            </Row>
          </Note>
        ) : null}

        {all.length === 0 ? (
          <KCard flat style={{ alignItems: 'center', gap: 10 }}>
            <PopIn>
              <Image source={images.done} contentFit="contain" style={{ width: 154, height: 144 }} accessibilityLabel="Ollie with a finished checklist" />
            </PopIn>
            <T k="h2" center>
              {t('ms.emptyTitle')}
            </T>
            <T k="b" center color={p.sub}>
              {t('ms.emptyBody')}
            </T>
            <View style={{ alignSelf: 'stretch', marginTop: 4 }}>
              <Btn label={t('ms.emptyCta')} trailingIcon="arrow_forward" onPress={() => router.replace('/past-questions')} />
            </View>
          </KCard>
        ) : (
          <>
            <Row gap={12}>
              <Image source={images.oops} contentFit="contain" style={{ width: 72, height: 72 }} accessibilityIgnoresInvertColors />
              <Col gap={4} f1>
                <T w="800">{t('ms.waiting')}</T>
                <T k="sm" color={p.sub}>
                  {t('ms.clear')}
                </T>
              </Col>
            </Row>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              <Chip label={t('ms.all', { n: all.length })} on={activeFilter === null} onPress={() => setFilter(null)} />
              {bySubject.map(([id, s]) => (
                <Chip key={id} label={`${s.name} · ${s.count}`} on={activeFilter === id} onPress={() => setFilter(id)} />
              ))}
            </ScrollView>

            <KCard tight onPress={coach} accessibilityLabel={t('mistakes.coach')} bg={p.violetBg} borderColor={K.violet} lipColor={K.violet}>
              <Row gap={12}>
                <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityIgnoresInvertColors />
                <T w="800" color={p.violetInk} style={{ flex: 1 }}>
                  {t('mistakes.coach')}
                </T>
                <Ms name="arrow_forward" color={p.violetInk} />
              </Row>
            </KCard>

            <Col gap={14}>
              {visible.map((e) => (
                <MistakeCard key={e.mistake.key} entry={e} />
              ))}
            </Col>
          </>
        )}
      </View>
    </Screen>
  );
}
