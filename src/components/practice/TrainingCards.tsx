import { Image } from 'expo-image';
import type { Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { Btn, Col, K, KPill, Ms, Ring, Rise, Row, T, kp, usePressed } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { BOB, Moves } from '@/components/onboarding/introMotion';
import type { DoneToday } from '@/components/practice/today';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';

/**
 * The card at the top of the Practice tab, in its three states (canvas "BoshPlus Practice + Profile redesign"):
 * `TrainingCard` (today's goal and the steps in order), `GoalDoneCard` (the goal is reached) and `FirstTrainingCard`
 * (nothing practised yet).
 */

export interface PlanItem {
  key: string;
  /** Roughly how long it takes. */
  minutes: number;
  art: ArtName;
  title: string;
  go: Href;
}

/** A coloured top and a white body, on one lip. */
function BigCard({ head, headStyle, color, children }: { head: ReactNode; headStyle?: object; color: string; children: ReactNode }) {
  const p = kp();
  return (
    <View style={{ borderRadius: 24, backgroundColor: p.card, overflow: 'hidden', marginBottom: 5, boxShadow: `0 5px 0 0 ${soft().bigLip}` }}>
      <View style={[{ padding: 18, flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: color }, headStyle]}>{head}</View>
      {children}
    </View>
  );
}

const Eyebrow = ({ children }: { children: string }) => (
  <T k="tag" color={soft().onViolet} style={{ letterSpacing: 1.2 }}>
    {children}
  </T>
);

/** A soft violet glow that grows out of the main button and fades, again and again. Nothing under Reduce Motion. */
function StartButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <View>
      <Moves frames={{ scaleX: [1, 1.07], scaleY: [1, 1.42], opacity: [0.4, 0] }} duration={1600} loop pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 56, borderRadius: 16, backgroundColor: K.violet }} />
      <Btn tone="violet" label={label} trailingIcon="arrow_forward" onPress={onPress} />
    </View>
  );
}

export function TrainingCard({ today, goal, title, sub, plan, startLabel, onStart, onStep }: { today: number; goal: number; title: string; sub: string; plan: PlanItem[]; startLabel: string; onStart: () => void; onStep: (go: Href) => void }) {
  const t = useT();
  const s = soft();
  return (
    <Rise>
      <BigCard
        color={K.violet}
        head={
          <>
            <Ring size="md" value={(Math.min(today, goal) / goal) * 100} color={K.gold} track="rgba(255,255,255,0.22)" hole={K.violet} accessibilityLabel={t('practiceNext.todayCount', { n: today, goal })}>
              <T k="num" size={24} lh={27} color="#ffffff">
                {today}
              </T>
              <T k="tag" color={s.onViolet} style={{ textTransform: 'none', letterSpacing: 0 }}>
                {t('px.of', { goal })}
              </T>
            </Ring>
            <Col gap={3} f1>
              <Eyebrow>{t('px.training')}</Eyebrow>
              <T k="h3" size={21} lh={26} color="#ffffff" accessibilityRole="header">
                {title}
              </T>
              <T k="sm" w="700" color={s.onViolet}>
                {sub}
              </T>
            </Col>
          </>
        }
      >
        {plan.length ? (
          <View style={{ paddingHorizontal: 14, paddingTop: 14, gap: 8 }}>
            {plan.map((item, i) => (
              <Step key={item.key} n={i + 1} item={item} onPress={() => onStep(item.go)} />
            ))}
          </View>
        ) : null}
        <View style={{ padding: 14, paddingBottom: 12 }}>
          <StartButton label={startLabel} onPress={onStart} />
        </View>
      </BigCard>
    </Rise>
  );
}

/** One numbered step. The first is lit up and carries the NEXT UP pill. */
function Step({ n, item, onPress }: { n: number; item: PlanItem; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const { pressed, ...press } = usePressed();
  const first = n === 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${n}. ${item.title}. ${t('practiceNext.minutes', { n: item.minutes })}`}
      onPress={onPress}
      {...press}
      style={{ minHeight: first ? 64 : 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, borderWidth: 2, borderColor: first ? K.violet : 'transparent', backgroundColor: first || pressed ? s.wash : 'transparent' }}
    >
      <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: first ? K.violet : s.track }}>
        <T k="lbl" w="900" color={first ? '#ffffff' : s.ink} maxFontSizeMultiplier={1}>
          {n}
        </T>
      </View>
      <ArtIcon name={item.art} size={first ? 40 : 32} />
      <Col f1>
        <T w={first ? '900' : '800'} numberOfLines={2}>
          {item.title}
        </T>
        {first ? (
          <T k="sm" w="600" color={p.sub}>
            {t('practiceNext.minutes', { n: item.minutes })}
          </T>
        ) : null}
      </Col>
      {first ? (
        <KPill fill="gold" label={t('px.nextUp')} style={{ boxShadow: `0 2px 0 0 ${K.goldEdge}` }} />
      ) : (
        <T k="lbl" color={p.sub}>
          {t('px.mins', { n: item.minutes })}
        </T>
      )}
    </Pressable>
  );
}

export function GoalDoneCard({ today, done, onBonus }: { today: number; done: DoneToday; onBonus: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const { pressed, ...press } = usePressed();
  const lines = [
    done.cards ? t(done.cards === 1 ? 'px.didCard' : 'px.didCards', { n: done.cards }) : null,
    done.mistakes ? t(done.mistakes === 1 ? 'px.didMistake' : 'px.didMistakes', { n: done.mistakes }) : null,
    done.lessons ? t(done.lessons === 1 ? 'px.didLesson' : 'px.didLessons', { n: done.lessons }) : null,
    ...done.drills.map((d) => t('px.didDrill', { topic: d.topic, right: d.right, total: d.total })),
  ].filter((x) => x !== null);
  // The goal can be reached with quizzes alone: then the questions are what was done.
  if (!lines.length) lines.push(t('px.didQuestions', { n: today }));
  return (
    <Rise>
      <BigCard
        color={s.done}
        head={
          <>
            <View style={{ width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: K.gold, boxShadow: `0 4px 0 0 ${K.goldEdge}` }}>
              <ArtIcon name="ui-done" size={52} />
            </View>
            <Col gap={3} f1>
              <T k="tag" color="#ffffff" style={{ letterSpacing: 1.2 }}>
                {t('px.training')}
              </T>
              <T k="h3" size={21} lh={26} color="#ffffff" accessibilityRole="header">
                {t('px.goalDone')}
              </T>
              <T k="sm" w="700" color="#ffffff">
                {t('px.doneSub', { n: today })}
              </T>
            </Col>
          </>
        }
      >
        <View style={{ paddingHorizontal: 16, paddingTop: 22, gap: 10 }}>
          {lines.map((line) => (
            <Row key={line} gap={10}>
              <ArtIcon name="ui-done" size={24} />
              <T w="700" color={p.sub} style={{ flex: 1 }}>
                {line}
              </T>
            </Row>
          ))}
          {/* The stamp comes down across the line between the green top and the white body. */}
          <Moves frames={{ scale: [1.8, 0.92, 1], rotate: [-14, -8, -8], opacity: [0, 1, 1] }} at={[0, 0.6, 1]} duration={600} delay={300} pointerEvents="none" style={{ position: 'absolute', right: 14, top: -16, paddingVertical: 4, paddingHorizontal: 10, borderWidth: 3, borderRadius: 10, borderColor: s.done, backgroundColor: '#ffffff' }}>
            <T k="tag" size={14} lh={18} w="900" color={s.done} accessible={false} maxFontSizeMultiplier={1} style={{ letterSpacing: 1.4 }}>
              {t('px.done')}
            </T>
          </Moves>
        </View>
        <View style={{ padding: 14, paddingBottom: 18, gap: 10 }}>
          <T k="sm" w="700" color={p.sub} style={{ marginHorizontal: 2 }}>
            {t('px.bonusLine')}
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('px.bonusDrill')}
            onPress={() => {
              haptic.tap();
              onBonus();
            }}
            {...press}
            style={[{ height: 52, borderRadius: 16, borderWidth: 2, borderColor: K.violet, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center' }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 4px 0 0 ${K.violet}` }]}
          >
            <T k="b" size={16} lh={20} w="900" color={s.ink} numberOfLines={1}>
              {t('px.bonusDrill')}
            </T>
          </Pressable>
        </View>
      </BigCard>
    </Rise>
  );
}

/** Under the goal-done card: the streak, and what tomorrow brings. */
export function StreakCard({ streak, cards }: { streak: number; cards: boolean }) {
  const t = useT();
  const p = kp();
  return (
    <Rise delay={80}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
        <Moves frames={BOB} duration={2400} loop ease="inOut">
          <Image source={images.streak} contentFit="contain" style={{ width: 76, height: 76 }} accessible={false} />
        </Moves>
        <Col f1 gap={2}>
          <T k="h3" size={17} lh={22}>
            {streak > 1 ? t('px.inARow', { n: streak }) : t('px.streakStarts')}
          </T>
          <T k="sm" w="600" color={p.sub}>
            {[t('px.tomorrow', { n: streak + 1 }), cards ? t('px.cardsBack') : null].filter(Boolean).join(' ')}
          </T>
        </Col>
      </View>
    </Rise>
  );
}

/** How many subjects the first-day picker shows; the rest are on the topic page. */
const FIRST_SUBJECTS = 6;

export function FirstTrainingCard({ subjects, onStart }: { subjects: { subjectId: string; name: string }[]; onStart: (subjectId?: string) => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const [picked, setPicked] = useState(subjects[0]?.subjectId);
  const shown = subjects.slice(0, FIRST_SUBJECTS);
  return (
    <Rise>
      <BigCard
        color={K.violet}
        headStyle={{ paddingBottom: 0, paddingRight: 8, alignItems: 'flex-end', gap: 4 }}
        head={
          <>
            <Col gap={5} f1 style={{ paddingBottom: 18 }}>
              <Eyebrow>{t('px.firstTag')}</Eyebrow>
              <T k="h2" size={21} lh={26} color="#ffffff" accessibilityRole="header">
                {t('px.firstTitle')}
              </T>
              <T k="sm" w="700" color={s.onViolet}>
                {t('px.firstBody')}
              </T>
            </Col>
            <Moves frames={{ rotate: [-3, 3, -3] }} duration={3000} loop ease="inOut" origin="bottom" style={{ marginBottom: -4 }}>
              <Image source={images.thinking} contentFit="contain" style={{ width: 92, height: 108 }} accessible={false} />
            </Moves>
          </>
        }
      >
        <View style={{ padding: 14, paddingTop: 16, paddingBottom: 12, gap: 14 }}>
          {shown.length > 1 ? (
            <Col gap={10}>
              <T k="sm" w="800" color={p.sub} style={{ marginHorizontal: 2 }}>
                {t('px.pickSubject')}
              </T>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {shown.map((x) => (
                  <SubjectChoice key={x.subjectId} subjectId={x.subjectId} name={x.name} on={x.subjectId === picked} onPress={() => setPicked(x.subjectId)} />
                ))}
              </View>
            </Col>
          ) : null}
          <StartButton label={t('px.startADrill')} onPress={() => onStart(picked)} />
        </View>
      </BigCard>
    </Rise>
  );
}

function SubjectChoice({ subjectId, name, on, onPress }: { subjectId: string; name: string; on: boolean; onPress: () => void }) {
  const p = kp();
  const s = soft();
  const art = subjectArt(subjectId);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={name}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ flexGrow: 1, flexBasis: '46%', minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 16, borderWidth: 2, borderColor: on ? K.violet : s.track, backgroundColor: on ? s.wash : p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${on ? K.violet : s.lip}` }}
    >
      {art ? <Image source={art} contentFit="contain" style={{ width: 34, height: 34 }} accessible={false} /> : <Ms name="menu_book" size={24} color={s.ink} />}
      <T k="sm" size={14} lh={18} w={on ? '900' : '800'} numberOfLines={2} style={{ flex: 1 }}>
        {name}
      </T>
    </Pressable>
  );
}

/** First day only: the three things that will fill this tab as the student practises. */
export function WhatShowsUp() {
  const t = useT();
  const p = kp();
  const rows: [ArtName, string, string][] = [
    ['review-cards', t('practice.reviewTitle'), t('px.hereCards')],
    ['mistakes', t('practiceNext.quickMistakes'), t('px.hereMistakes')],
    ['drill', t('practiceNext.topics'), t('px.hereTopics')],
  ];
  return (
    <Col gap={10}>
      <T k="h3" size={19} accessibilityRole="header">
        {t('px.here')}
      </T>
      {rows.map(([art, name, rest]) => (
        <View key={art} accessible accessibilityLabel={`${name} ${rest}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${soft().lip}` }}>
          <ArtIcon name={art} size={36} />
          <T size={14} lh={19} w="700" color={p.sub} style={{ flex: 1 }}>
            <T size={14} lh={19} w="900">
              {name}
            </T>{' '}
            {rest}
          </T>
        </View>
      ))}
    </Col>
  );
}
