import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, K, T, kp } from '@/components/kit';
import { ApparatusStrip, Choice, Label, OllieCard } from '@/components/lab/parts';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { gamePicture } from '@/components/ui/GameIcon';
import { haptic } from '@/lib/haptics';
import { shuffle } from '@/lab/numbers';
import { markPlan, PLANS, SLOT_LABEL, type PlanMarks, type Slot } from '@/lab/planning';
import { awardLabXp, usePracticalStore } from '@/lab/store';

type Place = Exclude<Slot, 'none'>;
const SLOTS: Place[] = ['independent', 'dependent', 'controlled'];

/**
 * Plan an experiment (canvas board "Planning"): tap a variable, then tap where it belongs; then choose what else a full plan
 * needs. Ollie marks it out of 7 and shows a model plan.
 */
export default function Planning() {
  useToolUsed('practical');
  const p = kp();
  const { plan: planId } = useLocalSearchParams<{ plan?: string }>();
  const plan = PLANS.find((x) => x.id === planId) ?? PLANS[0];
  const chipOrder = useMemo(() => shuffle(plan.chips.map((c) => c.text)), [plan]);
  const extraOrder = useMemo(() => shuffle(plan.extras.map((e) => e.text)), [plan]);
  const [placed, setPlaced] = useState<Record<string, Slot>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [stage, setStage] = useState<'sort' | 'extras' | 'marked'>('sort');
  const [extras, setExtras] = useState<string[]>([]);
  const [marks, setMarks] = useState<PlanMarks | null>(null);
  const [xp, setXp] = useState(0);
  const addEntry = usePracticalStore((s) => s.addEntry);
  const recordSkill = usePracticalStore((s) => s.recordSkill);

  const tone: Record<Place, { ink: string; bg: string; edge: string }> = {
    independent: { ink: K.blueEdge, bg: p.tint, edge: K.blue },
    dependent: { ink: p.mintInk, bg: p.mintBg, edge: K.mint },
    controlled: { ink: p.goldInk, bg: p.goldBg, edge: K.goldEdge },
  };
  const pool = chipOrder.filter((c) => !placed[c] || placed[c] === 'none');

  const place = (slot: Place) => {
    if (!picked || stage !== 'sort') return;
    haptic.tap();
    setPlaced((s) => ({ ...s, [picked]: slot }));
    setPicked(null);
  };
  const unplace = (text: string) => {
    if (stage !== 'sort') return;
    haptic.select();
    setPlaced((s) => ({ ...s, [text]: 'none' }));
  };
  const handIn = () => {
    const m = markPlan(plan, placed, extras);
    setMarks(m);
    setStage('marked');
    recordSkill('errors', m.total >= 5);
    setXp(awardLabXp(m.total * 3));
    addEntry({
      kind: 'plan',
      title: `${plan.title} (plan)`,
      subject: plan.subject,
      score: m.total,
      max: m.max,
      summary: 'planning question',
      details: [plan.question, ...SLOTS.map((s) => `${SLOT_LABEL[s]}: ${plan.chips.filter((c) => placed[c.text] === s).map((c) => c.text).join('; ') || '-'}`), `Also: ${extras.join('; ') || '-'}`],
    });
  };

  const footer =
    stage === 'sort' ? (
      <Btn label="Next: what else does the plan need?" onPress={() => setStage('extras')} disabled={!SLOTS.every((s) => chipOrder.some((c) => placed[c] === s))} />
    ) : stage === 'extras' ? (
      <Btn label="Hand in to Ollie" onPress={handIn} disabled={extras.length === 0} />
    ) : (
      <Btn
        label="Try again"
        tone="ghost"
        onPress={() => {
          setPlaced({});
          setExtras([]);
          setMarks(null);
          setStage('sort');
        }}
      />
    );

  return (
    <ToolScreen title="Plan an experiment" subtitle="A Level · planning question" fallback="/study-tools/practical" footer={<View style={{ paddingHorizontal: 16 }}>{footer}</View>}>
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <View style={{ borderRadius: 20, backgroundColor: p.hero, padding: 14, boxShadow: `0 5px 0 0 ${p.heroEdge}` }}>
          <T k="tag" w="900" color={p.heroSub}>
            The question
          </T>
          <T k="b" w="800" color="#FFFFFF" size={16} lh={22} style={{ marginTop: 4 }}>
            {plan.question}
          </T>
        </View>

        <ApparatusStrip
          title="Apparatus you could use"
          items={
            plan.id === 'thiosulfate'
              ? [
                  { picture: 'waterBath', label: 'Water bath' },
                  { picture: 'thermometer', label: 'Thermometer' },
                  { picture: 'stopwatch', label: 'Stopwatch' },
                  { picture: 'tripod', label: 'Tripod and gauze' },
                ]
              : [
                  { picture: 'thermometer', label: 'Thermometer' },
                  { picture: 'stopwatch', label: 'Stopwatch' },
                ]
          }
        />

        {SLOTS.map((slot) => {
          const here = chipOrder.filter((c) => placed[c] === slot);
          const target = picked !== null && stage === 'sort';
          const result = marks?.slots.find((s) => s.slot === slot);
          return (
            <Pressable key={slot} accessibilityRole="button" accessibilityLabel={`${SLOT_LABEL[slot]}: ${here.join(', ') || 'empty'}${target ? '. Tap to place here' : ''}`} onPress={() => place(slot)} disabled={!target} style={{ borderRadius: 18, backgroundColor: p.card, borderWidth: target ? 2 : 1.5, borderStyle: slot === 'controlled' || target ? 'dashed' : 'solid', borderColor: target ? K.blue : p.line, paddingVertical: 10, paddingHorizontal: 12, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Label color={tone[slot].ink}>{SLOT_LABEL[slot]}</Label>
                {result ? <Image source={gamePicture(result.ok ? 'check_circle' : 'cancel')} contentFit="contain" style={{ width: 18, height: 18 }} accessibilityLabel={result.ok ? 'Right' : 'Wrong'} /> : null}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {here.map((c) => (
                  <Pressable key={c} accessibilityRole="button" accessibilityLabel={`${c}. Tap to take it back`} onPress={() => unplace(c)} disabled={stage !== 'sort'} style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: tone[slot].bg, borderWidth: 1.5, borderColor: tone[slot].edge }}>
                    <T k="sm" w="900">
                      {c}
                    </T>
                  </Pressable>
                ))}
                {here.length === 0 || (slot === 'controlled' && stage === 'sort') ? (
                  <View style={{ minHeight: 34, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: tone[slot].edge }}>
                    <T k="sm" w="800" color={tone[slot].ink}>
                      {target ? 'Tap to place here' : 'Drop one here'}
                    </T>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}

        {stage === 'sort' && pool.length ? (
          <Col gap={6}>
            <Label>{picked ? 'Now tap where it goes' : 'Tap a variable to place it'}</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {pool.map((c) => {
                const on = picked === c;
                return (
                  <Pressable
                    key={c}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      haptic.select();
                      setPicked(on ? null : c);
                    }}
                    style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? p.tint : p.card, borderWidth: on ? 2 : 1.5, borderColor: on ? K.blue : p.line, boxShadow: `0 3px 0 0 ${on ? K.blueEdge : p.line}` }}
                  >
                    <T k="sm" w="900">
                      {c}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            <T k="sm" color={p.sub}>
              Not every one belongs in the plan: leave out anything that does not matter.
            </T>
          </Col>
        ) : null}

        {stage !== 'sort' ? (
          <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, padding: 14, gap: 8 }}>
            <Label color={p.violetInk}>A full plan also needs</Label>
            {extraOrder.map((e) => {
              const on = extras.includes(e);
              const right = plan.extras.find((x) => x.text === e)?.right;
              const state = stage === 'marked' ? (on ? (right ? 'right' : 'wrong') : 'idle') : on ? 'chosen' : 'idle';
              return <Choice key={e} label={e} size={14} height={46} state={state} disabled={stage === 'marked'} onPress={() => setExtras((x) => (on ? x.filter((y) => y !== e) : [...x, e]))} />;
            })}
          </View>
        ) : null}

        {marks ? (
          <>
            <OllieCard tone={marks.total >= 5 ? 'ok' : 'bad'} title={`${marks.total}/${marks.max} marks${xp ? ` · +${xp} XP` : ''}`} body="Saved in your practical notebook." />
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 18, backgroundColor: p.violetBg, padding: 12 }}>
              <Image source={images.labMarking} contentFit="contain" style={{ width: 48, height: 54 }} accessibilityIgnoresInvertColors />
              <T k="sm" color={p.sub} style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
                <T k="sm" w="900" color={p.violetInk} style={{ fontSize: 14, lineHeight: 20 }}>
                  A full plan:{' '}
                </T>
                {plan.model}
              </T>
            </View>
          </>
        ) : null}
      </Col>
    </ToolScreen>
  );
}
