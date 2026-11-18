import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { SUBJECT_ART } from '@/academic/subject-art';
import { Bar, Btn, Chip, Col, K, KCard, KPill, List, Ms, Row, RowI, SearchBox, Sect, T, kp, tint, type Tone } from '@/components/kit';
import { useLab } from '@/components/studytools/lab';
import { Chips, EmptyState, MathView, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { pathInfo } from '@/academic';
import { useAcademicProfile } from '@/store/academic';
import { FORMULAS, getFormula } from '@/studytools/formulas/data';
import { searchFormulas, topicsOf } from '@/studytools/formulas/search';
import { SUBJECT_LABEL, SUBJECT_ORDER, type Formula, type FormulaSubject } from '@/studytools/formulas/types';
import { questCount } from '@/studytools/game/lab';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { ArtIcon } from '@/components/ui/ArtIcon';

const SUBJECT_ICON: Record<FormulaSubject, string> = { mathematics: 'calculate', physics: 'bolt', chemistry: 'science', electrical: 'electrical_services', engineering: 'build' };

/** Each formula subject's picture (the same pictures as Learn): electrical formulas use the electronics one. */
const SUBJECT_PICTURE: Record<FormulaSubject, number> = { mathematics: SUBJECT_ART.mathematics, physics: SUBJECT_ART.physics, chemistry: SUBJECT_ART.chemistry, electrical: SUBJECT_ART.electronics, engineering: SUBJECT_ART.engineering };

const SUBJECT_TONE: Record<FormulaSubject, Tone> = { mathematics: 'blue', physics: 'violet', chemistry: 'pink', electrical: 'gold', engineering: 'orange' };

function FormulaRow({ formula, seen, last, onOpen }: { formula: Formula; seen: boolean; last: boolean; onOpen: () => void }) {
  const p = kp();
  return (
    <RowI last={last} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${formula.name}, ${SUBJECT_LABEL[formula.subject]}, ${formula.topic}${seen ? ', read' : ', new'}`}>
      <Image source={SUBJECT_PICTURE[formula.subject]} contentFit="contain" style={{ width: 36, height: 36 }} accessible={false} />
      <Col gap={2} f1>
        <T k="b" w="800" numberOfLines={1}>
          {formula.name}
        </T>
        <View pointerEvents="none">
          <MathView markup={formula.equation} size={14} color={p.sub} />
        </View>
      </Col>
      {seen ? <Ms name="check_circle" fill color={p.mintInk} /> : <KPill upper tone="gold" label="New" />}
    </RowI>
  );
}

export default function FormulaLibraryScreen() {
  useToolUsed('formulas');
  const router = useRouter();
  const p = kp();
  const params = useLocalSearchParams<{ subject?: string }>();
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const initialSubject = SUBJECT_ORDER.find((x) => x === params.subject) ?? 'all';
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<FormulaSubject | 'all'>(initialSubject);
  const [topic, setTopic] = useState<string>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const favorites = useStudyToolsStore((s) => s.favoriteFormulas);
  const recents = useStudyToolsStore((s) => s.recentFormulas);
  const seenFormulas = useLabStore((s) => s.seenFormulas);
  const { day, quests } = useLab();
  const quest = quests.find((q) => q.id === 'formula');
  const questNow = quest ? questCount(day, quest) : 0;
  const topics = useMemo(() => topicsOf(subject), [subject]);
  const results = useMemo(
    () => searchFormulas({ query, subject, topic, level: mineOnly ? profile.path : null, only: favoritesOnly ? favorites : undefined }),
    [query, subject, topic, mineOnly, favoritesOnly, favorites, profile.path],
  );
  const recentFormulas = recents.map(getFormula).filter((f): f is Formula => !!f);
  const filtering = query.trim() !== '' || topic !== 'all' || mineOnly || favoritesOnly;
  const open = (f: Formula) => router.push({ pathname: '/study-tools/formula', params: { id: f.id } });
  const reset = () => {
    setQuery('');
    setSubject('all');
    setTopic('all');
    setMineOnly(false);
    setFavoritesOnly(false);
  };
  const count = (x: FormulaSubject) => FORMULAS.filter((f) => f.subject === x).length;
  const groups = SUBJECT_ORDER.map((x) => ({ subject: x, items: results.filter((f) => f.subject === x) })).filter((g) => g.items.length > 0);

  return (
    <ToolScreen tool="formulas" title="Formula Library" subtitle={`${FORMULAS.length} formulas for your subjects`}>
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <SearchBox value={query} onChangeText={setQuery} placeholder="Search formulas, e.g. ohm" accessibilityLabel="Search formulas" returnKeyType="search" autoCorrect={false} />

        {quest ? (
          <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800" style={{ gap: 8 }}>
            <Row gap={12}>
              <ArtIcon name="alert-goal" size={48} />
              <Col f1>
                <T k="tag" color={p.goldInk}>
                  Today’s quest · {questNow >= quest.target ? 'done' : `${questNow} of ${quest.target}`}
                </T>
                <T k="b" w="800">
                  {quest.title}
                </T>
              </Col>
              <KPill xp label="+5 XP" />
            </Row>
            <Bar thin tone="gold" value={(questNow / quest.target) * 100} />
          </KCard>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }} accessibilityRole="toolbar" accessibilityLabel="Subject">
          <Chip
            label={`All · ${FORMULAS.length}`}
            on={subject === 'all'}
            onPress={() => {
              setSubject('all');
              setTopic('all');
            }}
          />
          {SUBJECT_ORDER.map((x) => (
            <Chip
              key={x}
              icon={SUBJECT_ICON[x]}
              art={SUBJECT_PICTURE[x]}
              iconFill={false}
              label={`${SUBJECT_LABEL[x]} · ${count(x)}`}
              accessibilityLabel={SUBJECT_LABEL[x]}
              on={subject === x}
              onPress={() => {
                setSubject(x);
                setTopic('all');
              }}
            />
          ))}
          <Chip icon="school" iconFill={false} label={`For ${info.short}`} on={mineOnly} onPress={() => setMineOnly((v) => !v)} accessibilityLabel={`Only formulas for ${info.short}`} />
          <Chip icon="bookmark" label={`Saved${favorites.length > 0 ? ` · ${favorites.length}` : ''}`} on={favoritesOnly} onPress={() => setFavoritesOnly((v) => !v)} accessibilityLabel="Only my favourite formulas" />
        </ScrollView>
        {subject !== 'all' && topics.length > 1 ? <Chips label="Topics" value={topic} onChange={setTopic} options={[{ id: 'all', label: 'All topics' }, ...topics.map((x) => ({ id: x, label: x }))]} /> : null}

        {!filtering && recentFormulas.length > 0 ? (
          <Col gap={8}>
            <Sect
              title="Recently Viewed"
              right={
                <T k="tag" color={p.sub}>
                  {seenFormulas.length} of {FORMULAS.length} read
                </T>
              }
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 6 }}>
              {recentFormulas.map((f) => (
                <KCard key={f.id} tight onPress={() => open(f)} accessibilityRole="button" accessibilityLabel={`Open ${f.name}`} style={{ width: 176, gap: 4 }}>
                  <T k="tag" color={tint(SUBJECT_TONE[f.subject]).fg}>
                    {SUBJECT_LABEL[f.subject]}
                  </T>
                  <T k="lbl" numberOfLines={1}>
                    {f.name}
                  </T>
                  <View pointerEvents="none">
                    <MathView markup={f.equation} size={13} color={p.sub} />
                  </View>
                </KCard>
              ))}
            </ScrollView>
          </Col>
        ) : null}

        {results.length === 0 ? (
          <EmptyState
            title={favoritesOnly && favorites.length === 0 ? 'Nothing saved yet' : 'No formulas found'}
            body={favoritesOnly && favorites.length === 0 ? 'Tap the bookmark on a formula to keep it here.' : 'Try a different word, or remove a filter.'}
            action={<Btn sm tone="soft" label="Clear filters" onPress={reset} />}
          />
        ) : (
          groups.map((g) => (
            <Col key={g.subject} gap={8}>
              <Sect
                title={SUBJECT_LABEL[g.subject]}
                right={
                  <T k="tag" color={p.sub}>
                    {g.items.filter((f) => seenFormulas.includes(f.id)).length} of {g.items.length} read
                  </T>
                }
              />
              <List>
                {g.items.map((f, i) => (
                  <FormulaRow key={f.id} formula={f} seen={seenFormulas.includes(f.id)} last={i === g.items.length - 1} onOpen={() => open(f)} />
                ))}
              </List>
            </Col>
          ))
        )}
      </Col>
    </ToolScreen>
  );
}
