import { useState } from 'react';
import { View } from 'react-native';

import { Btn, Col, T, kp } from '@/components/kit';
import { Magnifier } from '@/components/lab/Apparatus';
import { Choice, OllieCard, Panel, PicPill, Tip } from '@/components/lab/parts';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { playEvent } from '@/lib/sounds';
import { newReading, readingDescription, readingOptions, windowStart, type ReadingOption } from '@/lab/reading';
import { awardLabXp, usePracticalStore } from '@/lab/store';

const RIGHT_XP = 5;

function freshQuestion() {
  const value = newReading();
  return { value, options: readingOptions(value) };
}

/** Read the burette (canvas board "Reading"): a magnified burette and four readings, three of them classic mistakes. */
export default function ReadingDrill() {
  useToolUsed('practical');
  const p = kp();
  const [q, setQ] = useState(freshQuestion);
  const [picked, setPicked] = useState<number | null>(null);
  const [tally, setTally] = useState({ right: 0, done: 0 });
  const [xp, setXp] = useState(0);
  const recordSkill = usePracticalStore((s) => s.recordSkill);

  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    const ok = q.options[i].right;
    recordSkill('reading', ok);
    setTally((t) => ({ right: t.right + (ok ? 1 : 0), done: t.done + 1 }));
    playEvent(ok ? 'answer.right' : 'answer.wrong');
    setXp(ok ? awardLabXp(RIGHT_XP) : 0);
  };
  const next = () => {
    setQ(freshQuestion());
    setPicked(null);
    setXp(0);
  };

  const f: ReadingOption | null = picked === null ? null : q.options[picked];
  return (
    <ToolScreen
      title="Read the burette"
      subtitle="Exam skill · reading apparatus"
      fallback="/study-tools/practical"
      right={tally.done > 0 ? <PicPill tone="violet" label={`${tally.right}/${tally.done}`} accessibilityLabel={`${tally.right} right out of ${tally.done}`} /> : null}
      footer={
        <View style={{ paddingHorizontal: 16 }}>
          <Btn label={picked === null ? 'Pick a reading' : 'Try another reading'} tone={picked === null ? 'off' : 'primary'} disabled={picked === null} onPress={next} />
        </View>
      }
    >
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <T k="b" w="800" size={16} lh={22}>
          What is the final burette reading, in cm³?
        </T>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}>
          <Panel style={{ width: 150, borderRadius: 20, boxShadow: undefined }}>
            <Magnifier value={q.value} start={windowStart(q.value)} accessibilityLabel={readingDescription(q.value)} />
          </Panel>
          <Col gap={8} f1>
            {q.options.map((o, i) => (
              <Choice key={o.label} label={`${o.label} cm³`} state={picked === null ? 'idle' : o.right ? 'right' : picked === i ? 'wrong' : 'idle'} onPress={() => choose(i)} disabled={picked !== null} />
            ))}
          </Col>
        </View>
        {f ? (
          <OllieCard tone={f.right ? 'ok' : 'bad'} title={f.title} body={`${f.body}${xp > 0 ? ` +${xp} XP.` : ''}`} />
        ) : (
          <Tip>Read the bottom of the curved surface (the meniscus) with your eye level with it. Burettes are read to 2 decimal places, to the nearest 0.05 cm³.</Tip>
        )}
        {tally.done === 0 ? null : (
          <T k="sm" color={p.sub} center>
            Every reading is new: the meniscus moves each time.
          </T>
        )}
      </Col>
    </ToolScreen>
  );
}
