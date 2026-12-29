import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { SoftFoot, softPage, SubjectPic } from '@/components/exam-centre/ExamParts';
import { Btn, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { useT } from '@/i18n';
import { useFirstLesson } from '@/invite/first-lesson';
import type { InviteGift } from '@/invite/types';

import { Gift, PaleRays } from './GiftArt';
import { useRun } from './run';

const NUDGE_MS = 760;

/** The gift tied up: one knot for each part of the first lesson. The parts already read are undone. */
export function GiftWaiting({ gift, lessonDone, onBack }: { gift: InviteGift; lessonDone: boolean; onBack: () => void }) {
  const t = useT();
  const router = useRouter();
  const p = kp();
  const s = soft();
  const name = gift.name ?? t('invite.friendFallback');
  const lesson = useFirstLesson(lessonDone);
  const { parts, done } = lesson;
  const left = parts - done;
  const nudge = useRun(NUDGE_MS, { auto: true, delay: 500 });
  const { play } = nudge;
  // Each part read makes the gift jump again.
  useEffect(() => play(), [done, play]);
  const box = useAnimatedStyle(() => {
    const v = nudge.t.value;
    return { transform: [{ translateY: kf(v, NUDGE_MS, [[25, 0], [50, -16], [75, 0]], EASE.inOut) }, { scaleX: kf(v, NUDGE_MS, [[0, 1], [25, 1.1], [50, 0.94], [75, 1.04], [100, 1]], EASE.inOut) }, { scaleY: kf(v, NUDGE_MS, [[0, 1], [25, 0.88], [50, 1.09], [75, 0.95], [100, 1]], EASE.inOut) }] };
  });
  const tag = useAnimatedStyle(() => ({ transform: [{ rotate: `${kf(nudge.t.value, NUDGE_MS, [[0, -4], [40, 6], [75, -8], [100, -4]], EASE.inOut)}deg` }] }));
  const knots = Math.min(parts, 8);
  const undone = lessonDone ? knots : Math.floor((done / Math.max(1, parts)) * knots);

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot>
          <Btn tone="gold" trailingIcon="arrow_forward" label={lessonDone || done === 0 ? t('invite.startLesson') : t('invite.nextPart')} disabled={lessonDone} onPress={() => router.push(lesson.href as never)} />
        </SoftFoot>
      }
    >
      <TitleRow title={t('invite.giftFrom', { name })} onBack={onBack} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <View style={{ height: 356, borderRadius: 26, backgroundColor: '#7c4dff', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6', overflow: 'hidden', alignItems: 'center', paddingTop: 20 }}>
          <View style={{ position: 'absolute', top: -20 }}>
            <PaleRays size={430} opacity={lessonDone ? 0.16 : 0.07} />
          </View>
          <T size={24} lh={30} w="900" center color="#ffffff" accessibilityRole="header">
            {lessonDone ? t('invite.ready') : t('invite.tied')}
          </T>
          <T size={15} lh={21} w="700" center color="#ffffff" style={{ marginTop: 2, paddingHorizontal: 24 }}>
            {lessonDone ? t('invite.checkingGift') : parts ? (left === 1 ? t('invite.partLeft') : t('invite.partsLeft', { n: left })) : t('invite.oneLesson')}
          </T>
          <Animated.View style={[{ marginTop: 26, transformOrigin: 'bottom' }, box]}>
            <Gift size={174} />
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', left: 22, top: 104, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, borderRadius: 999, backgroundColor: '#ffffff', flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: 190, transformOrigin: 'left' }, tag]}>
            <StudentAvatar id={gift.avatar} size={30} />
            <T size={14} lh={19} w="900" color="#191930" numberOfLines={1} style={{ flexShrink: 1 }}>
              {t('invite.from', { name })}
            </T>
          </Animated.View>
          {knots ? (
            <Row gap={7} style={{ position: 'absolute', bottom: 16 }}>
              {Array.from({ length: knots }, (_, i) => (
                <View key={i} style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: i < undone ? '#11803c' : 'rgba(255,255,255,0.28)' }}>{i < undone ? <Ms name="check" size={16} color="#ffffff" /> : null}</View>
              ))}
            </Row>
          ) : null}
        </View>
        {lesson.title ? (
          <SoftCard>
            <Row gap={12}>
              <SubjectPic subjectId={lesson.subjectId} name={lesson.subject} size={50} />
              <View style={{ flex: 1 }}>
                <T size={17} lh={23} w="900">
                  {lesson.title}
                </T>
                <T size={14} lh={19} w="700" color={p.sub}>
                  {lessonDone ? t('invite.lessonDone') : parts ? t('invite.partOf', { n: Math.min(parts, done + 1), total: parts }) : lesson.subject}
                </T>
              </View>
            </Row>
            {parts ? (
              <Row gap={5} style={{ marginTop: 13 }}>
                {Array.from({ length: parts }, (_, i) => (
                  <View key={i} style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: lessonDone || i < done ? '#22c55e' : s.track }} />
                ))}
              </Row>
            ) : null}
          </SoftCard>
        ) : null}
        <T size={15} lh={21} w="700" color={p.sub} style={{ paddingHorizontal: 4 }}>
          {t('invite.waitingToo', { name })}
        </T>
      </View>
    </Screen>
  );
}
