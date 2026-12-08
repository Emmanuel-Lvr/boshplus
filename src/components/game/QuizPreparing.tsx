import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { images } from '@/assets';
import { Hdr, KCard, KPill, Ms, Row, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { Float } from '@/components/ui/motion';
import type { PreparedSet } from '@/questions/session';
import type { EnsureStatus } from '@/questions/service';

const STEP_MS = 2400;

/**
 * Shown while the AI writes (or checks) the questions for a quiz. The three steps are the real pipeline (read the material, write
 * the questions, check every answer a second time); they advance on a timer, because the server reports no progress, and the last
 * one keeps working until the questions arrive. Never a percentage, which would be a made-up number.
 */
export function QuizPreparing({ lesson, unit, revise = false }: { lesson: boolean; unit: boolean; revise?: boolean }) {
  const what = revise ? 'your revision questions' : lesson ? 'your lesson quiz' : unit ? 'your unit test' : "today’s questions";
  const steps = [
    revise ? 'Looking at the lessons you finished' : lesson ? 'Reading your lesson' : unit ? 'Reading the whole unit' : 'Picking from what you have learned',
    'Writing questions just for you',
    'Checking every answer a second time',
  ];
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (active >= steps.length - 1) return;
    const id = setTimeout(() => setActive((n) => n + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [active, steps.length]);

  const p = kp();
  const router = useRouter();
  return (
    <Screen tabBar={false}>
      <Hdr inset={false} title="Getting ready" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} backIcon="close" />
      <View style={{ alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingTop: 32 }} accessibilityRole="progressbar" accessibilityLabel={`Professor Ollie is writing ${what}`}>
        <Float>
          <Image source={images.reading} contentFit="contain" style={{ width: 150, height: 160 }} accessibilityLabel="Professor Ollie reading" />
        </Float>
        <T k="h3" center>
          Ollie is writing {what}
        </T>
        <KCard flat style={{ alignSelf: 'stretch', gap: 12 }}>
          {steps.map((label, i) => {
            const done = i < active;
            const current = i === active;
            return (
              <Row key={label} gap={12} style={{ opacity: done || current ? 1 : 0.45 }}>
                <View style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
                  {done ? <Ms name="check_circle" color={p.mintInk} fill /> : current ? <ActivityIndicator size="small" color={p.primary} /> : <Ms name="radio_button_unchecked" color={p.mute} />}
                </View>
                <T k="b" w={current ? '800' : '600'} color={done ? p.sub : p.text} style={{ flex: 1 }}>
                  {label}
                </T>
              </Row>
            );
          })}
        </KCard>
        <T k="sm" center color={p.sub}>
          Made for you from what you are studying. This takes a few seconds.
        </T>
      </View>
    </Screen>
  );
}

/** Tells the student where a quiz's questions came from: written by AI and double-checked, or the built-in backup set. */
export function SourceChip({ source, status }: { source: PreparedSet['source']; status: EnsureStatus }) {
  const text =
    source === 'ai'
      ? 'AI-written · checked'
      : source === 'mixed'
        ? 'AI-written + backup'
        : status === 'offline'
          ? 'Backup set · offline'
          : status === 'no-consent'
            ? 'Backup set · AI off'
            : 'Backup set';
  const ai = source !== 'backup';
  return <KPill tone={ai ? 'violet' : undefined} icon={ai ? 'auto_awesome' : 'inventory_2'} label={text} accessibilityLabel={text} />;
}
