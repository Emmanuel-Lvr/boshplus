import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { languageLogos } from '@/assets';
import { Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { useToolUsed } from '@/components/studytools/parts';
import { ChipRow, Head, ToolPage, toolInk } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { canArrange, splitAnswer } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { challengesFor, LANGUAGE_NAME, type ChallengeLanguage } from '@/studytools/code/challenges';
import { challengeIn } from '@/studytools/code/words';

type PuzzleLanguage = Exclude<ChallengeLanguage, 'sql'>;
const LANGS: PuzzleLanguage[] = ['python', 'javascript', 'cpp'];

/** Every "arrange the lines" puzzle of a language, for a student who wants to pick one or do one again. */
export default function ArrangeList() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const lang = useSettingsStore((s) => s.language);
  useToolUsed('code');
  const params = useLocalSearchParams<{ language?: string }>();
  const arranged = useChallengeStore((s) => s.arranged);
  const generated = useChallengeStore((s) => s.generated);
  const [language, setLanguage] = useState<PuzzleLanguage>(() => LANGS.find((l) => l === params.language) ?? 'python');
  const list = useMemo(() => challengesFor(language, generated).filter(canArrange).map((c) => challengeIn(c, lang)), [generated, lang, language]);
  const done = list.filter((c) => arranged[c.id] !== undefined).length;
  return (
    <ToolPage title={t('tl.code.ar.all')} fallback="/study-tools/code-challenges">
      <ChipRow items={LANGS.map((l) => ({ key: l, label: LANGUAGE_NAME[l], art: languageLogos[l] }))} value={language} onChange={setLanguage} label={t('tl.code.ts.language')} />
      <Head title={t('tl.code.ts.arrange')} right={t('tl.code.pr.score', { n: done, total: list.length })} style={{ marginTop: 14, marginBottom: 8 }} />
      <SoftCard style={{ paddingVertical: 2 }}>
        {list.map((c, i) => {
          const isDone = arranged[c.id] !== undefined;
          const n = splitAnswer(c.solution).lines.length;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={`${c.title}, ${t(isDone ? 'tl.code.ar.inOrder' : 'tl.code.ar.notDone')}`}
              onPress={() => {
                haptic.tap();
                router.push({ pathname: '/study-tools/code-arrange-play', params: { id: c.id } });
              }}
            >
              {({ pressed }) => (
                <Row gap={10} style={{ minHeight: 62, opacity: pressed ? 0.6 : 1, borderTopWidth: i === 0 ? 0 : 1.5, borderTopColor: p.line }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={16} lh={21} w="900">
                      {c.title}
                    </T>
                    <T size={14} lh={19} w="700" color={p.sub}>
                      {t('tl.code.ar.lines', { n })}
                    </T>
                  </View>
                  <Ms name={isDone ? 'check_circle' : 'chevron_right'} fill={isDone} size={24} color={isDone ? toolInk().ok : soft().ink} />
                </Row>
              )}
            </Pressable>
          );
        })}
      </SoftCard>
    </ToolPage>
  );
}
