import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Grid, K, KCard, Ms, Ring, T, kp } from '@/components/kit';
import { PicPill } from '@/components/lab/parts';
import { LAB_TILES } from '@/components/lab/pictures';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { gamePicture } from '@/components/ui/GameIcon';
import { subjectArt } from '@/academic/subject-art';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { CATALOGUE, ENGINE_ORDER, ENGINES, findPractical, LAB_SUBJECTS, LEVELS, practicalsFor, type CataloguePractical, type LabEngine, type LabLevel } from '@/lab/catalogue';
import { CHALLENGE_XP, DAILY_XP_CAP, skillPercent, usePracticalStore, type LabSubject, type PracticalSkill } from '@/lab/store';
import { findInstrument, INSTRUMENTS, type Instrument3D } from '@/lab3d/instruments';
import { mainInstrument } from '@/lab3d/practicals';

/** The older trainers: skills practised on their own (and the full acid–base titration), kept beside the practicals. */
/** Each lab engine's picture, for its heading in the list. */
const ENGINE_ART: Record<LabEngine, number> = { titration: LAB_TILES.titration, tube: LAB_TILES.qualitative, plot: LAB_TILES.measurePlot, scope: LAB_TILES.microscope, steps: LAB_TILES.practical };

const TRAINERS: { title: string; line: string; art: number; href: Href }[] = [
  { title: 'End-point trainer', line: 'Titrate drop by drop', art: LAB_TILES.endpoint, href: '/study-tools/practical/endpoint' },
  { title: 'Qualitative analysis', line: 'Find the hidden ion', art: LAB_TILES.qualitative, href: '/study-tools/practical/qualitative' },
  { title: 'Full titration', line: 'Bench to marking · 25 min', art: LAB_TILES.titration, href: '/study-tools/practical/titration' },
  { title: '3D instruments', line: 'All 44 models, full screen', art: LAB_TILES.measurePlot, href: '/study-tools/lab3d' as Href },
  { title: 'Read the burette', line: 'Meniscus, 2 decimal places', art: LAB_TILES.reading, href: '/study-tools/practical/reading' },
  { title: 'Uncertainty and errors', line: 'Percentage uncertainty', art: LAB_TILES.uncertainty, href: '/study-tools/practical/uncertainty' },
  { title: 'Plan an experiment', line: 'Rate and temperature', art: LAB_TILES.planChem, href: '/study-tools/practical/planning?plan=thiosulfate' as Href },
  { title: 'Circuit builder', line: 'Ammeter, voltmeter, R = V ÷ I', art: LAB_TILES.circuit, href: '/study-tools/practical/circuit' },
  { title: 'Plan a biology experiment', line: 'Light and photosynthesis', art: LAB_TILES.planBio, href: '/study-tools/practical/planning?plan=pondweed' as Href },
];

const SKILLS: { id: PracticalSkill; label: string; colour: string; practise?: { title: string; href: Href } }[] = [
  { id: 'reading', label: 'Reading', colour: K.mint, practise: { title: 'Reading apparatus', href: '/study-tools/practical/reading' } },
  { id: 'tables', label: 'Tables', colour: K.blue, practise: { title: 'Results tables', href: '/study-tools/practical/titration' } },
  { id: 'graphs', label: 'Graphs', colour: K.gold, practise: { title: 'Graphs: the pendulum', href: '/study-tools/practical/pendulum' } },
  { id: 'errors', label: 'Errors', colour: K.rose, practise: { title: 'Uncertainty and errors', href: '/study-tools/practical/uncertainty' } },
];

/** Each subject's colours on its card (the design's pink, violet and green). */
const SUBJECT_LOOK: Record<LabSubject, { fill: string; edge: string; tint: string }> = {
  chemistry: { fill: '#FF5C9E', edge: '#D82873', tint: '#FFF0F6' },
  physics: { fill: '#7C4DFF', edge: '#5A2EE6', tint: '#F3EFFF' },
  biology: { fill: '#8BD93A', edge: '#66AC1A', tint: '#F4FBEB' },
};

/** The four models on the 3D bench card. */
const BENCH_PICKS = ['titration', 'microscope', 'pendulum', 'ammeter'].map((k) => findInstrument(k)).filter((i): i is Instrument3D => !!i);

/** The card that opens the 3D bench (canvas "Practical Lab in 3D", board Home): four real models and what they do. */
function Bench3DCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`The 3D bench: ${INSTRUMENTS.length} real instruments in 3D. Turn them, zoom in and work their controls.`} onPress={onPress}>
      <View style={{ borderRadius: 22, backgroundColor: '#1F2340', padding: 16, gap: 12, boxShadow: '0 5px 0 0 #12152B', overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: '#7C6CFF' }}>
            <T k="tag" w="900" color="#FFFFFF" style={{ fontSize: 10, letterSpacing: 0.8 }}>
              NEW · 3D
            </T>
          </View>
          <T k="tag" w="800" color="#B9B6E6" style={{ letterSpacing: 0.8 }}>
            Works offline
          </T>
        </View>
        <T k="h3" w="900" color="#FFFFFF" size={19} lh={24}>
          {`Every instrument in 3D: all ${INSTRUMENTS.length}`}
        </T>
        <T k="sm" color="#D8D6F5">
          Turn the burette, focus the microscope, swing the pendulum. Each practical opens with its own apparatus on the 3D bench.
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {BENCH_PICKS.map((i) => (
            <Image key={i.key} source={i.thumb} contentFit="cover" style={{ flex: 1, aspectRatio: 0.9, borderRadius: 12, backgroundColor: '#E9EDF3' }} accessibilityIgnoresInvertColors />
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ms name="view_in_ar" size={20} color="#FFE08A" />
          <T k="b" w="900" color="#FFE08A">
            Open the 3D bench
          </T>
          <Ms name="arrow_forward" size={18} color="#FFE08A" />
        </View>
      </View>
    </Pressable>
  );
}

/** The picture beside a practical: its own tile where it has one, else its engine's. */
function tileFor(x: CataloguePractical): number {
  const own: Record<string, number> = {
    'a-redox': LAB_TILES.redox,
    'o-flame': LAB_TILES.flameTest,
    'o-gases': LAB_TILES.gasTests,
    'o-food': LAB_TILES.foodTests,
    'a-nonreducing': LAB_TILES.foodTests,
    'o-pendulum': LAB_TILES.pendulum,
    'o-ohm': LAB_TILES.circuit,
    'a-resistivity': LAB_TILES.circuit,
    'a-internal': LAB_TILES.circuit,
    'o-crystals': LAB_TILES.crystals,
    'a-aspirin': LAB_TILES.crystals,
  };
  if (own[x.id]) return own[x.id];
  if (x.engine === 'titration') return LAB_TILES.titration;
  if (x.engine === 'tube') return LAB_TILES.qualitative;
  if (x.engine === 'plot') return LAB_TILES.measurePlot;
  if (x.engine === 'scope') return LAB_TILES.microscope;
  return x.subject === 'biology' ? LAB_TILES.planBio : LAB_TILES.planChem;
}

/** One practical in the list: its main instrument in 3D (a picture of the model), its name and line. Opens its briefing. */
function PracticalRow({ it, onPress }: { it: CataloguePractical; onPress: () => void }) {
  const p = kp();
  const model = mainInstrument(it.id);
  return (
    <KCard tight onPress={onPress} accessibilityRole="button" accessibilityLabel={`${it.title}. ${it.desc}${model ? ' Apparatus in 3D.' : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, borderWidth: 0 }}>
      {model ? (
        <View>
          <Image source={model.thumb} contentFit="cover" style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: '#E9EDF3' }} accessibilityIgnoresInvertColors />
          <View style={{ position: 'absolute', right: -4, bottom: -4, paddingVertical: 1, paddingHorizontal: 5, borderRadius: 999, backgroundColor: '#1F2340', borderWidth: 1.5, borderColor: p.card }}>
            <T k="tag" w="900" color="#FFFFFF" style={{ fontSize: 9 }}>
              3D
            </T>
          </View>
        </View>
      ) : (
        <Image source={tileFor(it)} contentFit="contain" style={{ width: 48, height: 48 }} accessibilityIgnoresInvertColors />
      )}
      <Col gap={2} f1>
        <T k="b" w="800" size={16} lh={20}>
          {it.title}
        </T>
        <T k="sm" color={p.sub}>
          {it.desc}
        </T>
      </Col>
      <Ms name="chevron_right" size={24} color={p.primary} />
    </KCard>
  );
}

/**
 * The Practical Lab (canvas "every practical", board Main): pick up where you left off, choose O Level Form 5 or A Level
 * Upper Sixth and a science, and every practical for it is listed under its lab engine. Today's challenge, the skills
 * card and the older trainers stay below.
 */
export default function PracticalLab() {
  useToolUsed('practical');
  const p = kp();
  const router = useRouter();
  // The student's own level first (A Level students start on Upper Sixth); anyone else starts on Form 5.
  const path = useAcademicStore((s) => s.profile?.path);
  const [level, setLevel] = useState<LabLevel>(path === 'GCE_AL' ? 'a' : 'o');
  const [subject, setSubject] = useState<LabSubject>('chemistry');
  const skills = usePracticalStore((s) => s.skills);
  const xpDay = usePracticalStore((s) => s.xpDay);
  const challengeDone = usePracticalStore((s) => s.challengeDay === dayKey());
  const notebookCount = usePracticalStore((s) => s.entries.length);
  const lastOpened = usePracticalStore((s) => s.lastOpened);
  const resume = lastOpened ? findPractical(lastOpened.id) : undefined;
  const xpToday = xpDay.day === dayKey() ? xpDay.xp : 0;

  const go = (href: Href) => {
    haptic.tap();
    router.push(href);
  };

  const list = practicalsFor(level, subject);
  const groups = ENGINE_ORDER.map((e) => ({ engine: e, items: list.filter((x) => x.engine === e) })).filter((g) => g.items.length > 0);
  const total = CATALOGUE.filter((x) => x.level === level).length;
  const subjectName = LAB_SUBJECTS.find((s) => s.id === subject)?.name ?? '';

  const scored = SKILLS.filter((s) => s.practise).map((s) => ({ ...s, pct: skillPercent(skills[s.id]) }));
  const suggestion = scored.find((s) => s.pct === null) ?? [...scored].sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))[0];
  const trainers = [...TRAINERS, { title: 'My practical notebook', line: `${notebookCount} practical${notebookCount === 1 ? '' : 's'} · share`, art: LAB_TILES.notebook, href: '/study-tools/practical/notebook' as Href }];

  return (
    <ToolScreen
      title="Practical Lab"
      subtitle="GCE practical exam trainer"
      fallback="/study-tools"
      right={<PicPill tone="gold" picture="bolt" label={`${xpToday}/${DAILY_XP_CAP} XP`} accessibilityLabel={`${xpToday} of ${DAILY_XP_CAP} lab XP earned today`} />}
    >
      <Col gap={20} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        {resume ? (
          <View style={{ borderRadius: 16, backgroundColor: p.hero, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center', boxShadow: `0 5px 0 0 ${p.heroEdge}` }}>
            <Image source={images.lab} contentFit="contain" style={{ width: 84, height: 84 }} accessibilityIgnoresInvertColors />
            <Col gap={6} f1>
              <T k="tag" w="800" color={p.heroSub}>
                Pick up where you left off
              </T>
              <T k="b" w="900" size={18} lh={24} color="#FFFFFF">
                {resume.title}
              </T>
              <T k="sm" color="#E8E5FF">
                {lastOpened?.line}
              </T>
              <Btn label="Continue" tone="gold" sm trailingIcon="arrow_forward" onPress={() => go(resume.href)} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
            </Col>
          </View>
        ) : (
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
        )}

        <Bench3DCard onPress={() => go('/study-tools/lab3d' as Href)} />

        <View accessibilityRole="radiogroup" accessibilityLabel="Level" style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999, backgroundColor: p.tint }}>
          {(['o', 'a'] as LabLevel[]).map((lv) => {
            const on = lv === level;
            return (
              <Pressable
                key={lv}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${LEVELS[lv].name}, ${LEVELS[lv].form}`}
                onPress={() => {
                  haptic.select();
                  setLevel(lv);
                }}
                style={{ flex: 1, minHeight: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? p.card : 'transparent', boxShadow: on ? `0 3px 0 0 ${p.line}` : undefined }}
              >
                <T k="b" w="900" size={16} lh={20}>
                  {LEVELS[lv].name}
                </T>
                <T k="sm" w="700" color={p.sub}>
                  {LEVELS[lv].form}
                </T>
              </Pressable>
            );
          })}
        </View>

        <View accessibilityRole="radiogroup" accessibilityLabel="Subject" style={{ flexDirection: 'row', gap: 10 }}>
          {LAB_SUBJECTS.map((s) => {
            const on = s.id === subject;
            const look = SUBJECT_LOOK[s.id];
            const n = practicalsFor(level, s.id).length;
            // The subject's own picture at this level (A Level or O Level).
            const art = subjectArt(`${level === 'a' ? 'al' : 'ol'}-${s.id === 'physics' ? 'physics' : s.id === 'chemistry' ? 'chem' : 'bio'}`);
            return (
              <Pressable
                key={s.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${s.name}, ${n} practicals`}
                onPress={() => {
                  haptic.select();
                  setSubject(s.id);
                }}
                style={{ flex: 1, gap: 6, padding: 12, borderRadius: 18, backgroundColor: p.card, borderWidth: 2, borderColor: on ? look.fill : 'transparent', boxShadow: `0 4px 0 0 ${on ? look.edge : p.line}` }}
              >
                {art ? (
                  <Image source={art} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
                ) : (
                  <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: look.tint }}>
                    <Ms name={s.icon} size={22} color={look.edge} />
                  </View>
                )}
                <T k="b" w="800" size={14} lh={18} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {s.name}
                </T>
                <T k="sm" w="700" color={p.sub} numberOfLines={1}>
                  {`${n} practicals`}
                </T>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 2 }}>
          <T k="h2" accessibilityRole="header">{`${LEVELS[level].form} ${subjectName}`}</T>
          <T k="sm" color={p.sub}>
            {`${list.length} practicals across ${groups.length} ${groups.length === 1 ? 'lab engine' : 'lab engines'} · ${total} in ${LEVELS[level].name} altogether`}
          </T>
        </View>

        {groups.map((g) => (
          <Col key={g.engine} gap={10}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={ENGINE_ART[g.engine]} contentFit="contain" style={{ width: 36, height: 36 }} accessibilityIgnoresInvertColors />
              <T k="h3" accessibilityRole="header" style={{ flex: 1 }}>
                {ENGINES[g.engine].name}
              </T>
              <T k="tag" w="800" color={p.sub}>
                {`${g.items.length} ${g.items.length === 1 ? 'practical' : 'practicals'}`}
              </T>
            </View>
            {g.items.map((it) => (
              <PracticalRow key={it.id} it={it} onPress={() => go(`/study-tools/practical/brief?id=${it.id}` as Href)} />
            ))}
          </Col>
        ))}

        <View style={{ backgroundColor: p.card, borderRadius: 12, padding: 16, gap: 10, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ms name="timer" size={24} color={K.violet} />
            <T k="h3" accessibilityRole="header">
              Practical Exam Mode
            </T>
          </View>
          <T k="b" color={p.sub}>
            {`${level === 'o' ? 'Timed stations set out like the GCE O Level practical.' : 'Timed stations set out like the GCE A Level practical.'} No hints, a real clock, and Ollie marks it the way examiners do.`}
          </T>
          <Btn label="Start a mock paper" onPress={() => go('/study-tools/practical/stations')} />
        </View>

        <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, paddingVertical: 12, paddingHorizontal: 14, gap: 8 }}>
          <T k="tag" w="900" color={p.sub} style={{ letterSpacing: 0.9 }}>
            Your practical skills
          </T>
          <View style={{ flexDirection: 'row' }}>
            {SKILLS.map((s) => {
              const pct = skillPercent(skills[s.id]);
              return (
                <View key={s.id} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessible accessibilityLabel={`${s.label}: ${pct === null ? 'not tried yet' : `${pct} percent`}`}>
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

        <Col gap={10}>
          <T k="h3" accessibilityRole="header">
            Skill Trainers
          </T>
          <Grid cols={2} gap={10}>
            {trainers.map((t) => (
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
      </Col>
    </ToolScreen>
  );
}
