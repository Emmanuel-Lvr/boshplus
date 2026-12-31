import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { Col, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftChip } from '@/components/kit/SoftParts';
import { TickDot } from '@/components/library/Booklet';
import { useToolUsed } from '@/components/studytools/parts';
import { MathInk } from '@/components/tools/MathInk';
import { ChipRow, Head, OllieSays, ToolPage, toolInk, useFirstToday } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { toPlainText } from '@/studytools/formulas/markup';
import { findFormulas } from '@/studytools/find';
import { topicsOf } from '@/studytools/formulas/search';
import { equationLines } from '@/studytools/formulas/symbols';
import { SUBJECT_ORDER, type Formula, type FormulaSubject } from '@/studytools/formulas/types';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { formulasIn, subjectName } from '@/studytools/words';
import { FONT_SCALE_CAP } from '@/theme';

const BOXES: FormulaSubject[] = ['physics', ...SUBJECT_ORDER.filter((x) => x !== 'physics')];
/** The cards are paper: light in both themes. */
const HUES = ['#ffe9ee', '#fff1c9', '#dcf7e6', '#dff0ff', '#efe6ff'];
/** Only the cards on screen drop in; the rest are already in the box. */
const DROPS = 8;

function Card({ formula, index, read, drop, last, onOpen }: { formula: Formula; index: number; read: boolean; drop: boolean; last: boolean; onOpen: () => void }) {
  const t = useT();
  const calm = useReducedMotion();
  const falls = drop && !calm && index < DROPS;
  const v = useSharedValue(falls ? 0 : 1);
  useEffect(() => {
    if (falls) v.value = withDelay(350 + index * 110, withTiming(1, { duration: 520, easing: Easing.out(Easing.back(1.2)) }));
  }, [falls, index, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - v.value) * 420 }] }));
  const first = equationLines(formula.equation)[0];
  // A short formula stands beside its name, a long one under it.
  const beside = toPlainText(first).length <= 11 && formula.name.length <= 24;
  const maths = <MathInk markup={first} size={beside ? 20 : 17} fixed />;
  return (
    <Animated.View style={[{ marginTop: index === 0 ? 0 : -18 }, anim]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${formula.name}. ${toPlainText(first)}. ${t(read ? 'tl.form.read' : 'tl.form.notRead')}`} onPress={onOpen}>
        {({ pressed }) => (
          <View style={{ minHeight: last ? 74 : 92, paddingHorizontal: 16, paddingTop: 10, paddingBottom: last ? 10 : 28, borderRadius: 16, justifyContent: 'center', backgroundColor: HUES[index % HUES.length], boxShadow: '0 -2px 0 0 rgba(74,43,209,.14)', transform: [{ translateY: pressed ? -10 : 0 }] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={16} lh={21} w="900" color="#191930">
                  {formula.name}
                </T>
                {beside ? null : maths}
              </View>
              {beside ? maths : null}
              {read ? <TickDot size={20} color="#11803c" /> : <View style={{ width: 12, height: 12, margin: 4, borderRadius: 6, backgroundColor: '#FF8F1F' }} />}
            </View>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

export default function FormulasScreen() {
  useToolUsed('formulas');
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const lang = useSettingsStore((x) => x.language);
  const { height } = useWindowDimensions();
  const params = useLocalSearchParams<{ subject?: string }>();
  const profile = useAcademicProfile();
  const favorites = useStudyToolsStore((x) => x.favoriteFormulas);
  const recents = useStudyToolsStore((x) => x.recentFormulas);
  const seen = useLabStore((x) => x.seenFormulas);
  const drop = useFirstToday('formulas');
  const all = formulasIn(lang);

  const [box, setBox] = useState<FormulaSubject | 'kept'>(BOXES.find((x) => x === params.subject) ?? BOXES[0]);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<FormulaSubject | 'all'>('all');
  const [topic, setTopic] = useState('all');
  const [mine, setMine] = useState(false);

  const open = (f: Formula) => {
    haptic.tap();
    router.push({ pathname: '/study-tools/formula', params: { id: f.id } });
  };
  // The last kept card can be let go on its own page: the box is then the first one again.
  const shown = box === 'kept' && favorites.length === 0 ? BOXES[0] : box;
  const cards = useMemo(() => (shown === 'kept' ? all.filter((f) => favorites.includes(f.id)) : all.filter((f) => f.subject === shown)), [all, favorites, shown]);
  const found = useMemo(() => (searching ? findFormulas({ query, subject, topic, level: mine ? profile.path : null }, all) : []), [all, mine, profile.path, query, searching, subject, topic]);
  const unread = cards.some((f) => !seen.includes(f.id));

  if (searching) {
    const topics = subject === 'all' ? [] : topicsOf(subject, all);
    const last = query.trim() === '' && subject === 'all' && !mine ? recents.flatMap((id) => all.filter((f) => f.id === id)).slice(0, 4) : [];
    const list = (items: readonly Formula[]) => (
      <Col gap={10}>
        {items.map((f, i) => (
          <Card key={f.id} formula={f} index={i} read={seen.includes(f.id)} drop={false} last={i === items.length - 1} onOpen={() => open(f)} />
        ))}
      </Col>
    );
    return (
      <ToolPage
        title={t('tl.tool.formulas')}
        backLabel={t('tl.form.stopSearch')}
        onBack={() => {
          setSearching(false);
          setQuery('');
        }}
        head={
          <Row gap={8} style={{ flex: 1, height: 48, borderRadius: 16, paddingHorizontal: 12, backgroundColor: p.card, borderWidth: 2, borderColor: '#7c4dff', marginBottom: 3 }}>
            <Ms name="search" size={22} color={s.ink} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder={t('tl.form.search')}
              placeholderTextColor={p.sub}
              accessibilityLabel={t('tl.form.search')}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              maxLength={80}
              maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              style={{ flex: 1, minWidth: 0, color: p.text, fontFamily: 'NunitoSans_800ExtraBold', fontSize: 17, paddingVertical: 0 }}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('tl.clearSearch')} hitSlop={10} onPress={() => setQuery('')}>
                <Ms name="cancel" size={22} color={p.sub} />
              </Pressable>
            ) : null}
          </Row>
        }
      >
        <Col gap={14}>
          <ChipRow
            label={t('tl.form.subjects')}
            value={subject}
            onChange={(x) => {
              setSubject(x);
              setTopic('all');
            }}
            items={[{ key: 'all', label: t('tl.form.all') }, ...BOXES.map((x) => ({ key: x, label: subjectName(x, lang) }))]}
          />
          {topics.length > 1 ? <ChipRow label={t('tl.form.topics')} value={topic} onChange={setTopic} items={[{ key: 'all', label: t('tl.form.allTopics') }, ...topics.map((x) => ({ key: x, label: x }))]} /> : null}
          <Row>
            <SoftChip label={t('tl.form.mine', { path: pathInfo(profile.path).short })} on={mine} onPress={() => setMine((v) => !v)} />
          </Row>
          {last.length > 0 ? (
            <Col gap={8}>
              <Head title={t('tl.form.last')} />
              {list(last)}
            </Col>
          ) : null}
          {found.length === 0 ? <OllieSays picture={images.thinking} text={t('tl.form.none')} /> : <Head title={found.length === 1 ? t('tl.form.countOne') : t('tl.form.count', { n: found.length })} />}
          {list(found)}
        </Col>
      </ToolPage>
    );
  }

  const boxName = shown === 'kept' ? t('tl.form.kept') : subjectName(shown, lang);
  return (
    <ToolPage title={t('tl.tool.formulas')} right={<RoundBtn icon="search" label={t('tl.form.search')} onPress={() => setSearching(true)} />}>
      <Col gap={18}>
        <ChipRow
          label={t('tl.form.subjects')}
          value={shown}
          onChange={setBox}
          items={[...BOXES.map((x) => ({ key: x as FormulaSubject | 'kept', label: subjectName(x, lang) })), ...(favorites.length > 0 ? [{ key: 'kept' as const, label: t('tl.form.kept') }] : [])]}
        />
        {/* The cards stand in the box and slide behind its front. */}
        <View style={{ height: Math.max(360, Math.min(560, height - 370)), borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, overflow: 'hidden', backgroundColor: c.stage }}>
          <ScrollView key={shown} nestedScrollEnabled showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, paddingTop: 14, paddingBottom: 14 }}>
            {cards.map((f, i) => (
              <Card key={f.id} formula={f} index={i} read={seen.includes(f.id)} drop={drop} last={i === cards.length - 1} onOpen={() => open(f)} />
            ))}
          </ScrollView>
          <View style={{ height: 98, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: '#7c4dff', borderTopWidth: 6, borderTopColor: '#6a3be8', alignItems: 'center', justifyContent: 'center' }}>
            <View accessible style={{ minWidth: 130, maxWidth: '86%', paddingVertical: 8, paddingHorizontal: 18, borderRadius: 10, backgroundColor: '#ffffff', borderWidth: 3, borderColor: '#FFC93C' }}>
              <T size={18} lh={23} w="900" center color="#191930">
                {boxName}
              </T>
              <T size={14} lh={19} w="700" center color="#4b4b66">
                {cards.length === 1 ? t('tl.form.countOne') : t('tl.form.count', { n: cards.length })}
              </T>
            </View>
          </View>
        </View>
        <OllieSays picture={images.writing} text={t(shown === 'kept' ? 'tl.form.keptHint' : unread ? 'tl.form.hint' : 'tl.form.allRead')} />
      </Col>
    </ToolPage>
  );
}
