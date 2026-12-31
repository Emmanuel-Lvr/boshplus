import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { ActionMenu, LanguageLogo, type MenuItem } from '@/components/code/parts';
import { Btn, IconBtn, Row, T, kp } from '@/components/kit';
import { SoftCard } from '@/components/kit/SoftParts';
import { useToolUsed } from '@/components/studytools/parts';
import { Cartridge, CartridgeShelves } from '@/components/tools/code/Cartridge';
import { Computer, LanguageScreen, OllieScreen, ScreenOn, TypedCode, useAfter } from '@/components/tools/code/Computer';
import { Head, LinkRow, Quiet, ToolPage, useFirstToday } from '@/components/tools/ToolKit';
import { useT, type StringKey, type Translate } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { challengesFor, type ChallengeLanguage } from '@/studytools/code/challenges';
import { grammarFor, type LanguageId } from '@/studytools/code/languages';
import { sortedPrograms, useCodeStore, type Program } from '@/studytools/code/store';
import { languageName } from '@/studytools/code/words';

const ago = (at: number, t: Translate): string => {
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (m < 1) return t('tl.code.ago.now');
  if (m < 60) return t('tl.code.ago.min', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return t('tl.code.ago.hour', { n: h });
  const d = Math.round(h / 24);
  return d === 1 ? t('tl.code.ago.day') : t('tl.code.ago.days', { n: d });
};

const lineTotal = (p: Program): number => (p.files[0]?.content ?? '').replace(/\s+$/, '').split('\n').length;
const isEmpty = (p: Program): boolean => p.files.every((f) => f.content.trim() === '');

const taskLanguage = (language?: LanguageId): ChallengeLanguage => (language === 'javascript' || language === 'cpp' || language === 'sql' ? language : language === 'c' ? 'cpp' : 'python');

type Sort = 'recent' | 'name' | 'language';
const SORTS: Sort[] = ['recent', 'name', 'language'];
const SHOWN = 4;

/** The cartridge of the last program, pushed up into the computer from below. */
function LastCartridge({ language, play }: { language: LanguageId; play: boolean }) {
  const calm = useReducedMotion();
  const moving = play && !calm;
  const v = useSharedValue(moving ? 1 : 0);
  useEffect(() => {
    if (moving) v.value = withDelay(500, withTiming(0, { duration: 400, easing: Easing.bezier(0.5, 0, 0.6, 1.3) }));
  }, [moving, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: v.value * 46 }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 22, top: 215 }, anim]}>
      <Cartridge language={language} w={112} h={92} />
    </Animated.View>
  );
}

/** The home of BoshPlus Codes: Ollie's computer with the last program in it, and six cartridges to start another. */
export default function CodeHome() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const lang = useSettingsStore((s) => s.language);
  useToolUsed('code');
  const programs = useCodeStore((s) => s.programs);
  const remove = useCodeStore((s) => s.remove);
  const solved = useChallengeStore((s) => s.solved);
  const mine = useMemo(() => sortedPrograms(programs), [programs]);
  const [showAll, setShowAll] = useState(false);
  const [sort, setSort] = useState<Sort>('recent');
  const [sorting, setSorting] = useState(false);
  const play = useFirstToday('code-home');
  const latest = mine[0];
  const on = useAfter(latest ? 950 : 350, play);

  const list = useMemo(() => {
    if (sort === 'name') return [...mine].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'language') return [...mine].sort((a, b) => a.language.localeCompare(b.language) || b.updatedAt - a.updatedAt);
    return mine;
  }, [mine, sort]);
  const tasksIn = taskLanguage(latest?.language);
  const tasks = challengesFor(tasksIn);

  const open = (id: string) => {
    haptic.tap();
    router.push({ pathname: '/study-tools/code-editor', params: { program: id } });
  };
  const size = (prog: Program) => {
    if (prog.language === 'web') return t('tl.code.savedFiles', { n: prog.files.length });
    const n = lineTotal(prog);
    return n === 1 ? t('tl.code.saved1') : t('tl.code.saved', { n });
  };
  const confirmDelete = (prog: Program) =>
    Alert.alert(t('tl.code.deleteAsk'), t('tl.code.deleteBody', { name: prog.name }), [
      { text: t('tl.code.cancel'), style: 'cancel' },
      {
        text: t('tl.code.delete'),
        style: 'destructive',
        onPress: () => {
          remove(prog.id);
          playEvent('item.deleted');
        },
      },
    ]);

  const sortItems: MenuItem[] = SORTS.map((id) => ({ id, label: t(`tl.code.sort.${id}` as StringKey), icon: id === sort ? 'check_circle' : 'radio_button_unchecked' }));
  return (
    <ToolPage title={t('tl.code.title')} fallback="/study-tools">
      <View>
        {latest ? <LastCartridge language={latest.language} play={play} /> : null}
        <Computer height={232} on={on}>
          {on ? (
            <ScreenOn play={play}>{latest ? isEmpty(latest) ? <LanguageScreen language={latest.language} /> : <TypedCode code={latest.files[0].content} grammar={grammarFor(latest.language, latest.files[0].name)} play={play} /> : <OllieScreen text={t('tl.code.hello')} />}</ScreenOn>
          ) : null}
        </Computer>
        {latest ? (
          <Row gap={10} style={{ marginLeft: 146, minHeight: 64, marginTop: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={17} lh={21} w="900" numberOfLines={2} maxFontSizeMultiplier={1.2}>
                {latest.name}
              </T>
              <T size={14} lh={19} w="700" color={p.sub} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {size(latest)}
              </T>
            </View>
            <Btn sm tone="gold" label={t('tl.code.open')} accessibilityLabel={t('tl.code.openA11y', { name: latest.name, language: languageName(latest.language, lang) })} onPress={() => open(latest.id)} />
          </Row>
        ) : null}
      </View>

      <Head title={t(latest ? 'tl.code.startNew' : 'tl.code.startFirst')} style={{ marginTop: 18, marginBottom: 10 }} />
      <CartridgeShelves onPick={(language) => router.push({ pathname: '/study-tools/code-new', params: { language } })} />

      <View style={{ marginTop: 22 }}>
        <LinkRow art="ui-star" title={t('tl.code.tasks')} note={t('tl.code.tasksNote', { n: tasks.filter((c) => solved[c.id] !== undefined).length, total: tasks.length, language: languageName(tasksIn, lang) })} onPress={() => router.push({ pathname: '/study-tools/code-challenges', params: { language: tasksIn } })} />
      </View>

      {mine.length > 1 ? (
        <>
          <Head title={t('tl.code.programs')} right={<Quiet label={t('tl.code.sort')} icon="expand_more" onPress={() => setSorting(true)} />} style={{ marginTop: 18, marginBottom: 4 }} />
          <SoftCard style={{ paddingVertical: 2, paddingRight: 6 }}>
            {(showAll ? list : list.slice(0, SHOWN)).map((prog, i) => (
              <Row key={prog.id} gap={4} style={{ minHeight: 66, borderTopWidth: i === 0 ? 0 : 1.5, borderTopColor: p.line }}>
                <Pressable accessibilityRole="button" accessibilityLabel={t('tl.code.openA11y', { name: prog.name, language: languageName(prog.language, lang) })} onPress={() => open(prog.id)} style={{ flex: 1, minWidth: 0 }}>
                  {({ pressed }) => (
                    <Row gap={12} style={{ minHeight: 62, opacity: pressed ? 0.6 : 1 }}>
                      <LanguageLogo language={prog.language} size={34} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T size={16} lh={21} w="900" numberOfLines={1}>
                          {prog.name}
                        </T>
                        <T size={14} lh={19} w="700" color={p.sub} numberOfLines={1}>
                          {ago(prog.updatedAt, t)}
                        </T>
                      </View>
                    </Row>
                  )}
                </Pressable>
                <IconBtn icon="delete" label={t('tl.code.deleteA11y', { name: prog.name })} color={p.sub} onPress={() => confirmDelete(prog)} />
              </Row>
            ))}
          </SoftCard>
          {list.length > SHOWN ? <Quiet label={showAll ? t('tl.code.showFewer') : t('tl.code.showAll', { n: list.length })} icon={showAll ? 'expand_less' : 'expand_more'} onPress={() => setShowAll((v) => !v)} /> : null}
        </>
      ) : null}

      <ActionMenu visible={sorting} title={t('tl.code.sortTitle')} items={sortItems} onSelect={(id) => setSort(id as Sort)} onClose={() => setSorting(false)} />
    </ToolPage>
  );
}
