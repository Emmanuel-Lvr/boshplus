import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { languageLogos } from '@/assets';
import { Btn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn } from '@/components/kit/SoftParts';
import { useToolUsed } from '@/components/studytools/parts';
import { Bulb } from '@/components/tools/code/Bulb';
import { ChipRow, Head, ToolPage, useFirstToday } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { canArrange } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { challengesFor, LANGUAGE_NAME, type Challenge, type ChallengeLanguage, type ChallengeLevel } from '@/studytools/code/challenges';
import { challengeIn, levelName } from '@/studytools/code/words';

const LANGS: ChallengeLanguage[] = ['python', 'javascript', 'cpp', 'sql'];

/** The language to open on: the one asked for, else the one of the last task solved, else Python. */
function firstLanguage(asked: string | undefined, solved: Record<string, number>, all: Challenge[]): ChallengeLanguage {
  const wanted = LANGS.find((l) => l === asked);
  if (wanted) return wanted;
  const last = Object.entries(solved).sort((a, b) => b[1] - a[1])[0]?.[0];
  return all.find((c) => c.id === last)?.language ?? 'python';
}

/** A white tile with a name and what it is. */
function ModeTile({ title, note, onPress }: { title: string; note: string; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${note}`}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ flex: 1, minWidth: 0, marginBottom: 4 }}
    >
      {({ pressed }) => (
        <View style={{ minHeight: 72, borderRadius: 20, paddingHorizontal: 13, paddingVertical: 10, justifyContent: 'center', backgroundColor: p.card, top: pressed ? 4 : 0, boxShadow: pressed ? undefined : `0 4px 0 0 ${soft().lip}` }}>
          <T size={16} lh={21} w="900">
            {title}
          </T>
          <T size={14} lh={19} w="700" color={p.sub}>
            {note}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** Some tasks on one wire, four bulbs to a row. */
function BulbRow({ tasks, solved, nextId, from, play, onOpen }: { tasks: Challenge[]; solved: Record<string, number>; nextId?: string; /** How many bulbs lit before these: the light runs on from one group to the next. */ from: number; play: boolean; onOpen: (c: Challenge) => void }) {
  const t = useT();
  const rows = Array.from({ length: Math.ceil(tasks.length / 4) }, (_, i) => tasks.slice(i * 4, i * 4 + 4));
  let lit = from;
  return (
    <View style={{ gap: 12, marginTop: 4 }}>
      {rows.map((row, r) => (
        <View key={r}>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 51, height: 4, borderRadius: 2, backgroundColor: soft().lip }} />
          <Row gap={7} top>
            {row.map((c) => {
              const on = solved[c.id] !== undefined;
              const isNext = c.id === nextId;
              const delay = on ? 170 * lit : 0;
              if (on) lit += 1;
              return (
                <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${c.title}, ${t(on ? 'tl.code.ts.solved' : isNext ? 'tl.code.ts.isNext' : 'tl.code.ts.unsolved')}`} onPress={() => onOpen(c)} style={{ flex: 1, minWidth: 0 }}>
                  {({ pressed }) => (
                    <View style={{ alignItems: 'center', gap: 3, opacity: pressed ? 0.6 : 1 }}>
                      <Bulb state={on ? 'on' : 'off'} size={54} delay={delay} beckon={isNext} play={isNext || play} />
                      <T size={14} lh={17} w="800" center maxFontSizeMultiplier={1.15}>
                        {c.title}
                      </T>
                    </View>
                  )}
                </Pressable>
              );
            })}
            {Array.from({ length: 4 - row.length }, (_, i) => (
              <View key={`gap${i}`} style={{ flex: 1 }} />
            ))}
          </Row>
        </View>
      ))}
    </View>
  );
}

/** Coding tasks: every solved one lights its bulb, and the next one swells to be picked. */
export default function CodeTasks() {
  const router = useRouter();
  const t = useT();
  const lang = useSettingsStore((s) => s.language);
  useToolUsed('code');
  const params = useLocalSearchParams<{ language?: string }>();
  const solved = useChallengeStore((s) => s.solved);
  const arranged = useChallengeStore((s) => s.arranged);
  const generated = useChallengeStore((s) => s.generated);
  const [language, setLanguage] = useState<ChallengeLanguage>(() => firstLanguage(params.language, solved, [...challengesFor('all'), ...generated]));
  const play = useFirstToday('code-tasks');

  const own = useMemo(() => challengesFor(language).map((c) => challengeIn(c, lang)), [language, lang]);
  const made = useMemo(() => generated.filter((c) => c.language === language).map((c) => challengeIn(c, lang)), [generated, language, lang]);
  const nextUp = [...own, ...made].find((c) => solved[c.id] === undefined);
  const puzzles = [...own, ...made].filter(canArrange);
  const puzzle = puzzles.find((c) => arranged[c.id] === undefined) ?? puzzles[0];

  const open = (c: Challenge) => {
    haptic.tap();
    router.push({ pathname: '/study-tools/code-challenge', params: { id: c.id } });
  };
  const write = () => router.push({ pathname: '/study-tools/code-challenge-new', params: { language } });

  const done = (list: Challenge[]) => list.filter((c) => solved[c.id] !== undefined).length;
  const groups = [...([1, 2, 3] as ChallengeLevel[]).map((level) => ({ key: String(level), title: levelName(level, lang), tasks: own.filter((c) => c.level === level) })), { key: 'made', title: t('tl.code.ts.byOllie'), tasks: made }].filter((g) => g.tasks.length > 0);
  return (
    <ToolPage title={t('tl.code.tasks')} fallback="/study-tools/code" right={<RoundBtn icon="add" label={t('tl.code.ts.new')} onPress={write} />}>
      <ChipRow items={LANGS.map((l) => ({ key: l, label: LANGUAGE_NAME[l], art: languageLogos[l] }))} value={language} onChange={setLanguage} label={t('tl.code.ts.language')} />

      <Row gap={12} style={{ marginTop: 10, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: '#7c4dff', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {nextUp ? (
            <T size={15} lh={20} w="800" color="#ffffff">
              {t('tl.code.ts.next')}
            </T>
          ) : null}
          <T size={nextUp ? 23 : 19} lh={nextUp ? 29 : 25} w="900" color="#ffffff" accessibilityRole="header">
            {nextUp ? nextUp.title : t('tl.code.ts.all', { language: LANGUAGE_NAME[language] })}
          </T>
          {nextUp ? null : (
            <T size={15} lh={20} w="700" color="#ffffff">
              {t('tl.code.ts.allNote')}
            </T>
          )}
        </View>
        {nextUp ? <Btn sm tone="gold" label={t('tl.code.ts.start')} accessibilityLabel={t('tl.code.ts.startA11y', { title: nextUp.title })} onPress={() => open(nextUp)} /> : <Btn sm tone="gold" icon="add" label={t('tl.code.nw.title')} onPress={write} />}
      </Row>

      <Row gap={12} style={{ marginTop: 14, alignItems: 'stretch' }}>
        {puzzle ? <ModeTile title={t('tl.code.ts.arrange')} note={t('tl.code.ts.arrangeNote')} onPress={() => router.push({ pathname: '/study-tools/code-arrange-play', params: { id: puzzle.id } })} /> : null}
        <ModeTile title={t('tl.code.ts.guess')} note={t('tl.code.ts.guessNote')} onPress={() => router.push({ pathname: '/study-tools/code-predict', params: { language } })} />
      </Row>

      {groups.map((g, i) => (
        <View key={`${language}-${g.key}`}>
          <Head title={g.title} right={t('tl.code.pr.score', { n: done(g.tasks), total: g.tasks.length })} style={{ marginTop: 18 }} />
          <BulbRow tasks={g.tasks} solved={solved} nextId={nextUp?.id} from={groups.slice(0, i).reduce((n, x) => n + done(x.tasks), 0)} play={play} onOpen={open} />
        </View>
      ))}
    </ToolPage>
  );
}
