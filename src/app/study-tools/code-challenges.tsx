import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable } from 'react-native';

import { images } from '@/assets';
import { Col, Grid, Hero, Ico, K, KCard, KPill, List, Ms, Ring, Row, RowI, Sect, T, kp } from '@/components/kit';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { haptic } from '@/lib/haptics';
import { canArrange } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { allQuestions } from '@/studytools/code/predict';
import { CHALLENGES, LANGUAGE_NAME, LEVEL_NAME, type Challenge, type ChallengeLanguage, type ChallengeLevel } from '@/studytools/code/challenges';


type Filter = 'all' | ChallengeLanguage;

/** The list of coding challenges: progress at the top, then the tasks in three levels. */
export default function CodeChallengesScreen() {
  const router = useRouter();
  useToolUsed('code');
  const solved = useChallengeStore((s) => s.solved);
  const generated = useChallengeStore((s) => s.generated);
  const arranged = useChallengeStore((s) => s.arranged);
  const answered = useChallengeStore((s) => s.answered);
  const [filter, setFilter] = useState<Filter>('all');

  const everything = useMemo(() => [...CHALLENGES, ...generated], [generated]);
  const shown = useMemo(() => everything.filter((c) => !c.generated && (filter === 'all' || c.language === filter)), [everything, filter]);
  const mine = useMemo(() => generated.filter((c) => filter === 'all' || c.language === filter), [generated, filter]);
  const done = everything.filter((c) => solved[c.id] !== undefined).length;
  const total = everything.length;
  const levels = ([1, 2, 3] as ChallengeLevel[]).map((level) => ({ level, items: shown.filter((c) => c.level === level) })).filter((g) => g.items.length > 0);

  // The easiest challenge not solved yet (in the language chosen): the one to suggest.
  const nextUp = useMemo(() => [...shown, ...mine].sort((a, b) => a.level - b.level).find((c) => solved[c.id] === undefined), [shown, mine, solved]);

  // How far the two reading modes have got.
  const puzzles = useMemo(() => everything.filter(canArrange), [everything]);
  const puzzlesDone = puzzles.filter((c) => arranged[c.id] !== undefined).length;
  const questions = useMemo(() => allQuestions(generated), [generated]);
  const questionsDone = questions.filter((q) => answered[q.id] !== undefined).length;

  const options: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'python', label: 'Python' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'cpp', label: 'C++' },
    { id: 'sql', label: 'SQL' },
  ];

  const open = (c: Challenge) => {
    haptic.tap();
    router.push({ pathname: '/study-tools/code-challenge', params: { id: c.id } });
  };

  const p = kp();
  const go = (path: string) => {
    haptic.tap();
    router.push(path as never);
  };
  return (
    <ToolScreen title="Coding challenges" subtitle="Write it, check it, solve it" tool="code" fallback="/study-tools/code">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Hero>
          <Row gap={14}>
            <Ring size="md" value={total === 0 ? 0 : Math.round((done / total) * 100)} color={K.gold} track="rgba(255,255,255,0.18)" hole="#1b2163" accessibilityLabel={`${done} of ${total} solved`}>
              <T k="h3" color="#fff" maxFontSizeMultiplier={1.1}>
                {done}/{total}
              </T>
            </Ring>
            <Col gap={6} f1>
              <T k="tag" color={K.gold}>
                Your progress
              </T>
              <T k="h2" color="#fff" accessibilityRole="header">
                {done} solved
              </T>
              <T k="sm" color="#c9ceff">
                {done === 0 ? 'Start with a Level 1. Each one is a small task.' : done === total ? 'You solved them all. Well done!' : nextUp ? `Next up: ${nextUp.title}.` : 'Pick the next one. Ollie is cheering for you.'}
              </T>
              <Row gap={6} wrap>
                <KPill xp label="+10 XP each" />
                {nextUp ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Next up: ${nextUp.title}, ${LANGUAGE_NAME[nextUp.language]}`} onPress={() => open(nextUp)} hitSlop={8}>
                    <KPill bg="rgba(255,255,255,0.14)" fg="#fff" icon="arrow_forward" label="NEXT UP" />
                  </Pressable>
                ) : null}
              </Row>
            </Col>
          </Row>
        </Hero>

        <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => go('/study-tools/code-challenge-new')} accessibilityRole="button" accessibilityLabel="Ask Ollie for a new challenge">
          <Row gap={12}>
            <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
            <Col f1>
              <T k="b" w="800" color={p.violetInk}>
                Ask for a new challenge
              </T>
              <T k="sm" color={p.sub}>
                Ollie writes one, and checks it, just for you
              </T>
            </Col>
            <Ms name="arrow_forward" color={p.violetInk} />
          </Row>
        </KCard>

        <Col gap={8}>
          <Sect
            title="Quick Power-Ups"
            right={
              <T k="tag" color={p.sub}>
                No typing
              </T>
            }
          />
          <Grid cols={2}>
            <KCard tight onPress={() => go('/study-tools/code-arrange')} accessibilityRole="button" accessibilityLabel={`Arrange the lines. ${puzzlesDone} of ${puzzles.length} in order`} style={{ gap: 8 }}>
              <Ico icon="swap_vert" tone="orange" />
              <T k="b" w="800">
                Arrange the lines
              </T>
              <T k="sm" color={p.sub}>
                Put mixed-up code back in order · {puzzlesDone} of {puzzles.length}
              </T>
            </KCard>
            <KCard tight onPress={() => go('/study-tools/code-predict')} accessibilityRole="button" accessibilityLabel={`What does it print? ${questionsDone} of ${questions.length} right`} style={{ gap: 8 }}>
              <ArtIcon name="code" size={48} />
              <T k="b" w="800">
                What does it print?
              </T>
              <T k="sm" color={p.sub}>
                Read the code, then answer · {questionsDone} of {questions.length}
              </T>
            </KCard>
          </Grid>
        </Col>

        <Chips options={options} value={filter} onChange={setFilter} label="Challenge language" />

        {mine.length > 0 ? (
          <Col gap={8}>
            <Sect title="Made For You" right={<KPill upper tone="violet" label="By Ollie" />} />
            <List>
              {mine.map((c, i) => (
                <ChallengeRow key={c.id} challenge={c} solved={solved[c.id] !== undefined} onOpen={open} last={i === mine.length - 1} made />
              ))}
            </List>
          </Col>
        ) : null}

        {levels.map((group) => (
          <Col key={group.level} gap={8}>
            <Sect
              title={`Level ${group.level} · ${LEVEL_NAME[group.level]}`}
              right={
                <T k="tag" color={group.items.every((c) => solved[c.id] !== undefined) ? p.mintInk : p.sub}>
                  {group.items.filter((c) => solved[c.id] !== undefined).length} of {group.items.length}
                </T>
              }
            />
            <List>
              {group.items.map((c, i) => (
                <ChallengeRow key={c.id} challenge={c} solved={solved[c.id] !== undefined} onOpen={open} last={i === group.items.length - 1} number={i + 1} boss={group.level === 3} />
              ))}
            </List>
          </Col>
        ))}
      </Col>
    </ToolScreen>
  );
}

function ChallengeRow({ challenge: c, solved, onOpen, last, number, boss, made }: { challenge: Challenge; solved: boolean; onOpen: (c: Challenge) => void; last: boolean; number?: number; boss?: boolean; made?: boolean }) {
  const p = kp();
  return (
    <RowI last={last} onPress={() => onOpen(c)} accessibilityRole="button" accessibilityLabel={`${c.title}, ${LANGUAGE_NAME[c.language]}, ${solved ? 'solved' : 'not solved yet'}`}>
      {solved ? (
        <Ico size="sm" icon="check" fill="mint" />
      ) : made ? (
        <Ico size="sm" icon="auto_awesome" tone="violet" iconFill={false} />
      ) : boss ? (
        <Ico size="sm" icon="swords" tone="rose" />
      ) : (
        <Ico size="sm" tone="blue">
          <T k="lbl" color={p.onTint}>
            {number}
          </T>
        </Ico>
      )}
      <Col f1>
        <T k="b" w="800" numberOfLines={1}>
          {c.title}
        </T>
        <T k="sm" color={p.sub} numberOfLines={1}>
          {solved ? 'Solved · ' : ''}
          {made ? `Level ${c.level} · ` : ''}
          {c.topic} · {LANGUAGE_NAME[c.language]}
        </T>
      </Col>
      {solved ? <KPill tone="mint" label="+10 XP" /> : <KPill xp label="+10 XP" />}
    </RowI>
  );
}
