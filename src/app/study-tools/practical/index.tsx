import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Col, Grid, K, KCard, Ring, T, kp } from '@/components/kit';
import { PicPill, subjectPicture } from '@/components/lab/parts';
import { LAB_TILES } from '@/components/lab/pictures';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { gamePicture } from '@/components/ui/GameIcon';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { CHALLENGE_XP, skillPercent, usePracticalStore, type LabSubject, type PracticalSkill } from '@/lab/store';

interface Practical {
  title: string;
  line: string;
  /** The tile's picture. */
  art: number;
  href: Href;
}

const PRACTICALS: Record<LabSubject, Practical[]> = {
  chemistry: [
    { title: 'End-point trainer', line: 'Titrate drop by drop', art: LAB_TILES.endpoint, href: '/study-tools/practical/endpoint' },
    { title: 'Qualitative analysis', line: 'Find the hidden ion', art: LAB_TILES.qualitative, href: '/study-tools/practical/qualitative' },
    { title: 'Full titration', line: 'Bench to marking · 25 min', art: LAB_TILES.titration, href: '/study-tools/practical/titration' },
    { title: 'Read the burette', line: 'Meniscus, 2 decimal places', art: LAB_TILES.reading, href: '/study-tools/practical/reading' },
    { title: 'Uncertainty and errors', line: 'Percentage uncertainty', art: LAB_TILES.uncertainty, href: '/study-tools/practical/uncertainty' },
    { title: 'Plan an experiment', line: 'Rate and temperature', art: LAB_TILES.planChem, href: '/study-tools/practical/planning?plan=thiosulfate' as Href },
  ],
  physics: [
    { title: 'Simple pendulum', line: 'Time swings, plot T², find g', art: LAB_TILES.pendulum, href: '/study-tools/practical/pendulum' },
    { title: 'Circuit builder', line: 'Ammeter, voltmeter, R = V ÷ I', art: LAB_TILES.circuit, href: '/study-tools/practical/circuit' },
    { title: 'Practical exam mode', line: '4 timed stations, then marking', art: LAB_TILES.examMode, href: '/study-tools/practical/stations' },
  ],
  biology: [
    { title: 'Food tests', line: 'Starch, sugar, protein, lipid', art: LAB_TILES.foodTests, href: '/study-tools/practical/food-tests' },
    { title: 'Plan an experiment', line: 'Light and photosynthesis', art: LAB_TILES.planBio, href: '/study-tools/practical/planning?plan=pondweed' as Href },
  ],
};

const SUBJECTS: { id: LabSubject; label: string }[] = [
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'biology', label: 'Biology' },
  { id: 'physics', label: 'Physics' },
];

const SKILLS: { id: PracticalSkill; label: string; colour: string; practise?: { title: string; href: Href } }[] = [
  { id: 'reading', label: 'Reading', colour: K.mint, practise: { title: 'Reading apparatus', href: '/study-tools/practical/reading' } },
  { id: 'tables', label: 'Tables', colour: K.blue, practise: { title: 'Results tables', href: '/study-tools/practical/titration' } },
  { id: 'graphs', label: 'Graphs', colour: K.gold, practise: { title: 'Graphs: the pendulum', href: '/study-tools/practical/pendulum' } },
  { id: 'errors', label: 'Errors', colour: K.rose, practise: { title: 'Uncertainty and errors', href: '/study-tools/practical/uncertainty' } },
];

/**
 * The Practical Lab (canvas board "Main"): today's lab challenge, how each practical skill is going, and the practicals for
 * each science.
 */
export default function PracticalLab() {
  useToolUsed('practical');
  const p = kp();
  const router = useRouter();
  const [subject, setSubject] = useState<LabSubject>('chemistry');
  const skills = usePracticalStore((s) => s.skills);
  const xpTotal = usePracticalStore((s) => s.xpTotal);
  const challengeDone = usePracticalStore((s) => s.challengeDay === dayKey());
  const notebookCount = usePracticalStore((s) => s.entries.length);

  const go = (href: Href) => {
    haptic.tap();
    router.push(href);
  };

  // Ollie suggests the weakest skill that has a practice, or one not tried yet.
  const scored = SKILLS.filter((s) => s.practise).map((s) => ({ ...s, pct: skillPercent(skills[s.id]) }));
  const suggestion = scored.find((s) => s.pct === null) ?? [...scored].sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))[0];

  const tiles = [...PRACTICALS[subject], { title: 'My practical notebook', line: `${notebookCount} practical${notebookCount === 1 ? '' : 's'} · share`, art: LAB_TILES.notebook, href: '/study-tools/practical/notebook' as Href }];

  return (
    <ToolScreen title="Practical Lab" subtitle="GCE practical exam trainer" fallback="/study-tools" right={<PicPill tone="xp" picture="bolt" label={`${xpTotal} XP`} accessibilityLabel={`${xpTotal} XP earned in the lab`} />}>
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Today’s lab challenge: hit the titration end point within one drop. ${challengeDone ? 'Done today.' : `${CHALLENGE_XP} XP.`}`} onPress={() => go('/study-tools/practical/endpoint')}>
          <View style={{ borderRadius: 22, backgroundColor: p.hero, paddingVertical: 14, paddingLeft: 16, paddingRight: 124, minHeight: 116, boxShadow: `0 5px 0 0 ${p.heroEdge}` }}>
            <T k="tag" w="900" color={p.heroSub} style={{ letterSpacing: 0.9 }}>
              Today’s lab challenge
            </T>
            <T k="h3" w="900" color="#FFFFFF" size={18} lh={23} style={{ marginTop: 4 }}>
              Hit the titration end point within one drop
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
              <Image source={gamePicture(challengeDone ? 'check_circle' : 'bolt')} contentFit="contain" style={{ width: 20, height: 20 }} accessibilityIgnoresInvertColors />
              <T k="lbl" w="800" color="#FFE08A">
                {challengeDone ? 'Done today · come back tomorrow' : `+${CHALLENGE_XP} XP · 5 min`}
              </T>
            </View>
            <Image source={images.lab} contentFit="contain" style={{ position: 'absolute', right: 4, bottom: 0, width: 116, height: 128 }} accessibilityIgnoresInvertColors />
          </View>
        </Pressable>

        <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, paddingVertical: 12, paddingHorizontal: 14, gap: 8 }}>
          <T k="tag" w="900" color={p.sub} style={{ letterSpacing: 0.9 }}>
            Your practical skills
          </T>
          <View style={{ flexDirection: 'row' }}>
            {SKILLS.map((s) => {
              const pct = skillPercent(skills[s.id]);
              return (
                <View key={s.id} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessible accessibilityLabel={`${s.label}: ${pct === null ? (s.practise ? 'not tried yet' : 'coming soon') : `${pct} percent`}`}>
                  <Ring size="sm" value={pct ?? 0} color={s.colour}>
                    <T k="lbl" w="900">
                      {pct === null ? '–' : `${pct}%`}
                    </T>
                  </Ring>
                  <T k="tag" w="800" color={p.text} style={{ textTransform: 'none', fontSize: 11 }}>
                    {s.label}
                  </T>
                </View>
              );
            })}
          </View>
          {suggestion?.practise ? (
            <Pressable accessibilityRole="button" onPress={() => go(suggestion.practise!.href)} style={{ minHeight: 32, justifyContent: 'center' }}>
              <T k="sm" color={p.sub} center>
                Ollie suggests:{' '}
                <T k="sm" w="900" color={p.roseInk}>
                  {suggestion.practise.title}
                </T>{' '}
                next
              </T>
            </Pressable>
          ) : null}
        </View>

        <View accessibilityRole="tablist" accessibilityLabel="Subject" style={{ flexDirection: 'row', gap: 8 }}>
          {SUBJECTS.map((s) => {
            const on = subject === s.id;
            return (
              <Pressable
                key={s.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic.select();
                  setSubject(s.id);
                }}
                style={{ flex: 1, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 16, borderWidth: on ? 2 : 1.5, borderColor: on ? K.blue : p.line, backgroundColor: on ? p.tint : p.card, boxShadow: `0 4px 0 0 ${on ? K.blueEdge : p.line}` }}
              >
                <Image source={subjectPicture(s.id)} contentFit="contain" style={{ width: 30, height: 30 }} accessibilityIgnoresInvertColors />
                <T k="lbl" w={on ? '900' : '800'} size={14} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {s.label}
                </T>
              </Pressable>
            );
          })}
        </View>


        <Grid cols={2} gap={10}>
          {tiles.map((t) => (
            <KCard key={t.title} tight onPress={() => go(t.href)} accessibilityRole="button" accessibilityLabel={`${t.title}. ${t.line}`} style={{ flex: 1, gap: 4 }}>
              <Image source={t.art} contentFit="contain" style={{ width: 52, height: 52 }} accessibilityIgnoresInvertColors />
              <T k="b" w="900">
                {t.title}
              </T>
              <T k="sm" color={p.sub}>
                {t.line}
              </T>
            </KCard>
          ))}
        </Grid>
      </Col>
    </ToolScreen>
  );
}
