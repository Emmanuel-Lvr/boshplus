import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';

import { LanguageLogo } from '@/components/code/parts';
import { Col, Hero, Ico, K, List, Ms, Ring, Row, RowI, T, kp } from '@/components/kit';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { canArrange, splitAnswer } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, LANGUAGE_NAME, type Challenge, type ChallengeLanguage } from '@/studytools/code/challenges';


type Filter = 'all' | Exclude<ChallengeLanguage, 'sql'>;

/** The list of "arrange the lines" puzzles: one for each challenge whose answer has a few lines. */
export default function ArrangeListScreen() {
  const router = useRouter();
  useToolUsed('code');
  const arranged = useChallengeStore((s) => s.arranged);
  const generated = useChallengeStore((s) => s.generated);
  const [filter, setFilter] = useState<Filter>('all');

  const all = useMemo(() => [...CHALLENGES, ...generated].filter(canArrange), [generated]);
  const shown = useMemo(() => all.filter((c) => filter === 'all' || c.language === filter), [all, filter]);
  const done = all.filter((c) => arranged[c.id] !== undefined).length;

  const options: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'python', label: 'Python' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'cpp', label: 'C++' },
  ];

  const open = (c: Challenge) => {
    haptic.tap();
    router.push({ pathname: '/study-tools/code-arrange-play', params: { id: c.id } });
  };

  const p = kp();
  return (
    <ToolScreen title="Arrange the lines" subtitle="Put the code in the right order" tool="code" fallback="/study-tools/code-challenges">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Hero>
          <Row gap={14}>
            <Ring size="md" value={all.length === 0 ? 0 : Math.round((done / all.length) * 100)} color={K.gold} track="rgba(255,255,255,0.18)" hole="#1b2163" accessibilityLabel={`${done} of ${all.length} in order`}>
              <T k="h3" color="#fff" maxFontSizeMultiplier={1.1}>
                {done}/{all.length}
              </T>
            </Ring>
            <Col gap={4} f1>
              <T k="tag" color={K.gold}>
                Your progress
              </T>
              <T k="h2" color="#fff" accessibilityRole="header">
                {done} in order
              </T>
              <T k="sm" color="#c9ceff">
                The lines are mixed up. Tap them in the order the program runs. No typing.
              </T>
            </Col>
          </Row>
        </Hero>
        <Chips options={options} value={filter} onChange={setFilter} label="Puzzle language" />
        <List>
          {shown.map((c, i) => {
            const isDone = arranged[c.id] !== undefined;
            return (
              <RowI key={c.id} last={i === shown.length - 1} onPress={() => open(c)} accessibilityRole="button" accessibilityLabel={`${c.title}, ${LANGUAGE_NAME[c.language]}, ${isDone ? 'in order' : 'not done yet'}`}>
                {isDone ? <Ico size="sm" icon="check" fill="mint" /> : <LanguageLogo language={c.language} size={36} />}
                <Col f1>
                  <T k="b" w="800" numberOfLines={1}>
                    {c.title}
                  </T>
                  <T k="sm" color={p.sub} numberOfLines={1}>
                    {splitAnswer(c.solution).lines.length} lines · {c.topic}
                  </T>
                </Col>
                <Ms name="chevron_right" color={p.mute} />
              </RowI>
            );
          })}
        </List>
      </Col>
    </ToolScreen>
  );
}
