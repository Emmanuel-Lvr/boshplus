import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Col, K, KCard, KPill, Ms, Pop, Row, Sect, T, kp } from '@/components/kit';
import { OllieStrip, OnboardingScreen } from '@/components/onboarding/OnboardingScreen';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { nextJourneyRoute, SETUP_STEP_XP, yearGroups } from '@/data/onboarding';
import { useOnboardingStore } from '@/store/onboarding';

type YearOption = (typeof yearGroups)['hnd']['years'][number];

function YearCard({ option, number, selected, onPress }: { option: YearOption; number: string; selected: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <KCard
      sel={selected}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${option.label}, ${option.sub}`}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={{ alignItems: 'center', gap: 8, paddingTop: 18, paddingBottom: 14, paddingHorizontal: 10 }}
    >
      <View style={{ width: 76, height: 76, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? K.blue : p.track, boxShadow: selected ? `0 4px 0 0 ${K.blueEdge}` : undefined }}>
        <T allowFontScaling={false} w="900" size={40} lh={44} color={selected ? '#ffffff' : p.sub}>
          {number}
        </T>
      </View>
      <Col gap={2} style={{ alignItems: 'center' }}>
        <T k="h3" center>
          {option.label}
        </T>
        <T k="sm" center color={p.sub}>
          {option.sub}
        </T>
      </Col>
      {selected ? (
        <Pop>
          <KPill xp icon="bolt" label={`+${SETUP_STEP_XP} XP`} />
        </Pop>
      ) : (
        <Ms name="radio_button_unchecked" color={p.mute} />
      )}
    </KCard>
  );
}

export default function YearScreen() {
  const router = useRouter();
  const p = kp();
  const family = useOnboardingStore((s) => s.family);
  const year = useOnboardingStore((s) => s.year);
  const setYear = useOnboardingStore((s) => s.setYear);
  const earn = useOnboardingStore((s) => s.earn);

  // GCE has no year step, so this screen only ever shows the group of the chosen family.
  const group = family === 'bts' ? yearGroups.bts : yearGroups.hnd;

  return (
    <OnboardingScreen step="year" canContinue={year !== null} onContinue={() => router.push(nextJourneyRoute('year', { family, level: null, status: null }) as never)}>
      <Col gap={16}>
        <OllieStrip title="Academic Baseline" body="Calibrating Professor Ollie" />
        <Col gap={6}>
          <T k="h1" accessibilityRole="header">
            Which year are you in?
          </T>
          <T k="b" color={p.sub}>
            Helps Professor Ollie calibrate question difficulty and tailored exam pacing.
          </T>
        </Col>

        <Col gap={10}>
          <Sect title={group.title} right={<KPill upper tone="orange" label={group.hint} />} />
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {group.years.map((y, i) => (
              <View key={y.id} style={{ flexBasis: '46%', flexGrow: 1 }}>
                <YearCard
                  option={y}
                  number={(y.label.match(/\d+/)?.[0] ?? String(i + 1)).slice(0, 2)}
                  selected={year === y.id}
                  onPress={() => {
                    setYear(y.id);
                    earn('year');
                  }}
                />
              </View>
            ))}
          </View>
        </Col>

        <KCard tight flat bg={p.tealBg} borderColor="transparent">
          <Row gap={12} top>
            <ArtIcon name="icon-syllabus" size={44} />
            <Col gap={2} f1>
              <T k="b" w="800">
                Dynamic Syllabus Mapping
              </T>
              <T k="sm" color={p.sub}>
                Your question bank and timed mock exams will automatically match this syllabus year.
              </T>
            </Col>
          </Row>
        </KCard>
      </Col>
    </OnboardingScreen>
  );
}
