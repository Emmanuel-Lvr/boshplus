import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Chips, EmptyState, MathView, SearchField, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { useAcademicProfile } from '@/store/academic';
import { FORMULAS, getFormula } from '@/studytools/formulas/data';
import { searchFormulas, topicsOf } from '@/studytools/formulas/search';
import { SUBJECT_LABEL, SUBJECT_ORDER, type Formula, type FormulaSubject } from '@/studytools/formulas/types';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { colors, game } from '@/theme';

const SUBJECT_ICON: Record<FormulaSubject, string> = { mathematics: 'calculate', physics: 'bolt', chemistry: 'science', electrical: 'electrical_services', engineering: 'build' };

function FormulaRow({ formula, favorite, seen, onOpen, onToggle }: { formula: Formula; favorite: boolean; seen: boolean; onOpen: () => void; onToggle: () => void }) {
  return (
    <View className="relative">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${formula.name}, ${SUBJECT_LABEL[formula.subject]}, ${formula.topic}${seen ? ', read' : ''}`}
        onPress={onOpen}
        className="gap-1.5 rounded-xl bg-surface-container-lowest p-space-md"
        style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
      >
        <View className="flex-row items-center gap-2 pr-10">
          <Icon name={SUBJECT_ICON[formula.subject]} size={16} color={colors.primary} />
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary" numberOfLines={1}>
            {SUBJECT_LABEL[formula.subject]} · {formula.topic}
          </Text>
        </View>
        <View className="flex-row items-center gap-1.5 pr-10">
          <Text variant="headline-sm" style={{ fontSize: 16, lineHeight: 21 }} className="shrink">
            {formula.name}
          </Text>
          {seen ? <Icon name="check_circle" size={16} color={game['mint-edge']} /> : null}
        </View>
        <View className="rounded-lg bg-surface-container-low px-2 py-1.5" pointerEvents="none">
          <MathView markup={formula.equation} size={17} />
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={favorite ? `Remove ${formula.name} from favourites` : `Add ${formula.name} to favourites`}
        accessibilityState={{ selected: favorite }}
        onPress={onToggle}
        hitSlop={6}
        className="absolute right-1 top-1 h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: favorite ? 'rgba(255,201,60,0.28)' : 'transparent' }}
      >
        <Icon name={'star'} size={24} color={favorite ? game.yellow : colors['on-surface-variant']} />
      </Pressable>
    </View>
  );
}

export default function FormulaLibraryScreen() {
  useToolUsed('formulas');
  const router = useRouter();
  const params = useLocalSearchParams<{ subject?: string }>();
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const initialSubject = SUBJECT_ORDER.find((s) => s === params.subject) ?? 'all';

  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<FormulaSubject | 'all'>(initialSubject);
  const [topic, setTopic] = useState<string>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const favorites = useStudyToolsStore((s) => s.favoriteFormulas);
  const recents = useStudyToolsStore((s) => s.recentFormulas);
  const toggleFavorite = useStudyToolsStore((s) => s.toggleFavoriteFormula);
  const seenFormulas = useLabStore((s) => s.seenFormulas);

  const topics = useMemo(() => topicsOf(subject), [subject]);
  const results = useMemo(
    () => searchFormulas({ query, subject, topic, level: mineOnly ? profile.path : null, only: favoritesOnly ? favorites : undefined }),
    [query, subject, topic, mineOnly, favoritesOnly, favorites, profile.path],
  );
  const recentFormulas = recents.map(getFormula).filter((f): f is Formula => !!f);
  const filtering = query.trim() !== '' || subject !== 'all' || topic !== 'all' || mineOnly || favoritesOnly;

  const open = (f: Formula) => router.push({ pathname: '/study-tools/formula', params: { id: f.id } });
  const reset = () => {
    setQuery('');
    setSubject('all');
    setTopic('all');
    setMineOnly(false);
    setFavoritesOnly(false);
  };

  return (
    <ToolScreen tool="formulas" title="Formula Library" subtitle={`${FORMULAS.length} formulas for your subjects`}>
      <View className="gap-space-md px-gutter">
        <SearchField value={query} onChangeText={setQuery} placeholder="Search formulas, e.g. ohm, moles, quadratic" label="Search formulas" />
        <Chips
          label="Subjects"
          value={subject}
          onChange={(s) => {
            setSubject(s);
            setTopic('all');
          }}
          options={[{ id: 'all' as const, label: 'All' }, ...SUBJECT_ORDER.map((s) => ({ id: s, label: SUBJECT_LABEL[s] }))]}
        />
        {subject !== 'all' && topics.length > 1 ? <Chips label="Topics" value={topic} onChange={setTopic} options={[{ id: 'all', label: 'All topics' }, ...topics.map((t) => ({ id: t, label: t }))]} /> : null}

        <View className="flex-row flex-wrap gap-2">
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: mineOnly }}
            accessibilityLabel={`Only formulas for ${info.short}`}
            onPress={() => setMineOnly((v) => !v)}
            className="min-h-[40px] flex-row items-center gap-1.5 rounded-full px-3"
            style={{ backgroundColor: mineOnly ? colors['primary-container'] : colors['surface-container-lowest'], boxShadow: mineOnly ? undefined : `0 2px 0 0 ${colors['outline-variant']}` }}
          >
            <Icon name="school" size={16} color={mineOnly ? colors['on-primary'] : colors['on-surface-variant']} />
            <Text variant="label-md" weight="800" style={{ color: mineOnly ? colors['on-primary'] : colors['on-surface'] }}>
              For {info.short}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: favoritesOnly }}
            accessibilityLabel="Only my favourite formulas"
            onPress={() => setFavoritesOnly((v) => !v)}
            className="min-h-[40px] flex-row items-center gap-1.5 rounded-full px-3"
            style={{ backgroundColor: favoritesOnly ? colors['primary-container'] : colors['surface-container-lowest'], boxShadow: favoritesOnly ? undefined : `0 2px 0 0 ${colors['outline-variant']}` }}
          >
            <Icon name="star" size={16} color={favoritesOnly ? colors['on-primary'] : game.yellow} />
            <Text variant="label-md" weight="800" style={{ color: favoritesOnly ? colors['on-primary'] : colors['on-surface'] }}>
              Favourites {favorites.length > 0 ? `(${favorites.length})` : ''}
            </Text>
          </Pressable>
        </View>

        {!filtering && recentFormulas.length > 0 ? (
          <View className="gap-space-xs">
            <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              Recently viewed
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} style={{ marginHorizontal: -16 }}>
              <View className="w-2" />
              {recentFormulas.map((f) => (
                <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`Open ${f.name}`} onPress={() => open(f)} className="min-h-[44px] justify-center rounded-2xl bg-surface-container-lowest px-3" style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}>
                  <Text variant="label-md" weight="800" numberOfLines={1} style={{ maxWidth: 180 }}>
                    {f.name}
                  </Text>
                </Pressable>
              ))}
              <View className="w-2" />
            </ScrollView>
          </View>
        ) : null}

        <Text variant="label-md" weight="800" accessibilityLiveRegion="polite" className="text-on-surface-variant">
          {results.length} {results.length === 1 ? 'formula' : 'formulas'} · {seenFormulas.length} of {FORMULAS.length} read
        </Text>

        {results.length === 0 ? (
          <EmptyState
            icon={favoritesOnly && favorites.length === 0 ? 'star' : 'search_off'}
            title={favoritesOnly && favorites.length === 0 ? 'No favourites yet' : 'No formulas found'}
            body={favoritesOnly && favorites.length === 0 ? 'Tap the star on a formula to keep it here.' : 'Try a different word, or remove a filter.'}
            action={<TactileButton label="Clear filters" tone="soft" size="sm" onPress={reset} />}
          />
        ) : (
          <View className="gap-space-sm">
            {results.map((f) => (
              <FormulaRow key={f.id} formula={f} favorite={favorites.includes(f.id)} seen={seenFormulas.includes(f.id)} onOpen={() => open(f)} onToggle={() => toggleFavorite(f.id)} />
            ))}
          </View>
        )}
      </View>
    </ToolScreen>
  );
}
