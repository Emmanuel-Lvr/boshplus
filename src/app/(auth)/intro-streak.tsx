import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { IntroHeader, IntroShell, IntroTitle } from '@/components/onboarding/IntroShell';
import { Bar, Bob, Col, K, KCard, KPill, Ms, Note, Pop, Pulse, Row, T, kp, tint } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { FUN_FONT, game } from '@/theme';

/** The sample week: the first four days done, today (Friday) waiting for a tap, the weekend still to come. */
const TODAY = 4;

/** Intro 4 of 4: the daily streak, as a sample week the student can complete by tapping today. */
export default function IntroStreakScreen() {
  const router = useRouter();
  const t = useT();
  const [done, setDone] = useState(false);
  const letters = t('intro.streakWeek').split('');

  const markToday = () => {
    haptic.success();
    playSound('streak');
    setDone(true);
  };

  const p = kp();
  const count = done ? 5 : 4;
  const art = (
    <View style={{ width: '100%', gap: 16 }}>
      <KCard bg={p.orangeBg} borderColor={K.orange} lipColor={K.orange} style={{ gap: 14 }}>
        <Row gap={12}>
          <Bob>
            <Image source={images.streak} contentFit="contain" style={{ width: 104, height: 104 }} accessibilityLabel={t('intro.streakArt')} />
          </Bob>
          <Col gap={2} f1>
            <Row gap={4} accessible accessibilityLabel={`${count} ${t('intro.streakDays')}`}>
              <GameIcon name="local_fire_department" size={40} />
              <T size={72} lh={76} color={p.orangeInk} style={{ fontFamily: FUN_FONT, textShadowColor: '#ffffff', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 }}>
                {count}
              </T>
            </Row>
            <T k="tag" color={p.orangeInk}>
              {t('intro.streakDays')}
            </T>
            {done ? (
              <Pop>
                <KPill xp icon="bolt" label="+10 XP" style={{ alignSelf: 'flex-start' }} />
              </Pop>
            ) : (
              <KPill label={t('intro.streakNotYet')} bg={p.card} fg={p.orangeInk} style={{ alignSelf: 'flex-start' }} />
            )}
          </Col>
        </Row>

        <Row between>
          {letters.map((label, i) => {
            const isDone = i < TODAY || (i === TODAY && done);
            return (
              <View key={`${label}-${i}`} style={{ alignItems: 'center', gap: 4 }}>
                {isDone ? (
                  i === TODAY ? (
                    <Pop>
                      <DoneDay />
                    </Pop>
                  ) : (
                    <DoneDay />
                  )
                ) : i === TODAY ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('intro.streakMark')} onPress={markToday} hitSlop={4}>
                    <View>
                      <Pulse size={36} color="rgba(255,143,31,0.4)" spread={6} />
                      <View style={{ width: 36, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: K.orange, backgroundColor: p.card }}>
                        <GameIcon name="local_fire_department" size={18} />
                      </View>
                    </View>
                  </Pressable>
                ) : (
                  <View style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line }} />
                )}
                <T k="tag" color={i === TODAY ? p.text : p.sub}>
                  {label}
                </T>
              </View>
            );
          })}
        </Row>

        <Col gap={6}>
          <Row between>
            <T k="lbl">{t('intro.streakGoal')}</T>
            <T k="sm" w="800">
              {done ? '20 / 20 XP' : '10 / 20 XP'}
            </T>
          </Row>
          <Bar tone="gold" value={done ? 100 : 50} track={p.card} />
        </Col>
      </KCard>

      <Row gap={8} accessibilityLabel={t('intro.streakParties')}>
        {[5, 10, 15].map((d) => {
          const look = tint(d <= count + 1 && d === 5 ? 'gold' : 'grey');
          return (
            <View key={d} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 16, backgroundColor: look.bg }}>
              <View style={{ opacity: d <= count + 1 && d === 5 ? 1 : 0.55 }}>
                <GameIcon name="trophy" size={24} />
              </View>
              <T k="lbl" color={look.fg}>
                {t('intro.streakDayN', { n: d })}
              </T>
            </View>
          );
        })}
      </Row>

      <Note picture icon="ac_unit" iconColor="#0EA5E9">
        {t('intro.streakFreeze')}
      </Note>
    </View>
  );
  return (
    <IntroShell
      header={<IntroHeader step={4} onBack={() => router.back()} />}
      art={art}
      title={<IntroTitle title={t('intro.streakTitle')} accent={t('intro.streakAccent')} accentColor={game['orange-edge']} />}
      body={t('intro.streakBody')}
      cta={t('intro.meetOllie')}
      onCta={() => router.push('/(auth)/journey')}
    />
  );
}

/** A finished day: an orange dot with a tick. */
function DoneDay() {
  return (
    <View style={{ width: 36, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: K.orange, boxShadow: '0 3px 0 0 #d96f00' }}>
      <Ms name="check" fill size={18} color="#ffffff" />
    </View>
  );
}
