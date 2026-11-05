import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { ScanState, StatusLine } from '@/components/smartscan/ScanParts';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useScanFavourites } from '@/smartscan/favourites';
import { plainMath, questionTitle, smartScanApi, SmartScanError, type SearchFilters, type SearchResult } from '@/smartscan/api';
import { useAcademicProfile } from '@/store/academic';
import { colors, FONT_SCALE_CAP } from '@/theme';

/** Highlights the words of the search in a line of text (case-insensitive, whole words and their beginnings). */
function Highlighted({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  return (
    <>
      {text.split(re).map((piece, i) =>
        i % 2 ? (
          <Text key={i} variant="body-md" weight="800" style={{ backgroundColor: '#FFF1C9', color: colors['on-surface'] }}>
            {piece}
          </Text>
        ) : (
          piece
        ),
      )}
    </>
  );
}

const stems = (q: string) => q.toLowerCase().split(/[^a-z0-9à-ÿ]+/i).filter((w) => w.length >= 3).map((w) => (w.length > 5 ? w.slice(0, w.length - 2) : w));

/**
 * Search every scanned question of the student's path, by meaning of the words ("integrate" finds "integration"), with
 * the paper, year and section of each. Opened from a paper, it can also search just that paper.
 */
export default function SmartScanSearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ paper?: string; q?: string }>();
  const path = useAcademicProfile().path;
  const [text, setText] = useState(params.q ?? '');
  const [scope, setScope] = useState<'all' | 'paper'>(params.paper ? 'paper' : 'all');
  const [year, setYear] = useState<number | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [counts, setCounts] = useState<{ paper: number; all: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const favourites = useScanFavourites((s) => s.items);
  const seq = useRef(0);

  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) return;
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const filters: SearchFilters = { ...(scope === 'paper' && params.paper ? { paper: params.paper } : {}), ...(year ? { year } : {}) };
        // Opened from a paper, the other tab's count comes too, so both tabs say how many they hold.
        const [r, other] = await Promise.all([
          smartScanApi.search(path, q, filters),
          params.paper ? smartScanApi.search(path, q, scope === 'paper' ? {} : { paper: params.paper }) : Promise.resolve(null),
        ]);
        if (mine !== seq.current) return;
        setResult(r);
        setProblem(null);
        if (other) setCounts(scope === 'paper' ? { paper: r.total, all: other.total } : { paper: other.total, all: r.total });
      } catch (error) {
        if (mine === seq.current) setProblem(error instanceof SmartScanError ? error.message : 'Search is not available right now.');
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [text, scope, year, path, params.paper]);

  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));
  const words = stems(text);

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="gap-3 px-4 pb-2 pt-1">
        <View className="flex-row items-center gap-2">
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} className="h-12 w-12 items-center justify-center rounded-2xl bg-surface-container">
            <Icon name="arrow_back_ios_new" size={22} color={colors['on-surface']} />
          </Pressable>
          <Text variant="headline-md" className="flex-1 text-on-surface" accessibilityRole="header">
            Find questions
          </Text>
        </View>
        <View className="h-[52px] flex-row items-center gap-2 rounded-2xl border-2 border-primary-container bg-surface-container-lowest pl-3.5 pr-1.5">
          <Icon name="search" size={22} color={colors['on-surface-variant']} />
          <TextInput
            autoFocus
            maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={text}
            onChangeText={(v) => setText(v.slice(0, 120))}
            placeholder="A topic, a word, a formula…"
            placeholderTextColor={colors.outline}
            returnKeyType="search"
            className="flex-1 text-on-surface"
            style={{ fontSize: 16, fontWeight: '700' }}
            accessibilityLabel="Search questions"
          />
          {text ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setText('')} className="h-11 w-11 items-center justify-center">
              <Icon name="close" size={22} color={colors['on-surface-variant']} />
            </Pressable>
          ) : null}
        </View>
        {params.paper ? (
          <View accessibilityRole="tablist" accessibilityLabel="Where to search" className="flex-row gap-1 rounded-2xl bg-surface-container p-1">
            {(['paper', 'all'] as const).map((s) => {
              const on = s === scope;
              const n = counts && text.trim().length >= 2 ? (s === 'paper' ? counts.paper : counts.all) : null;
              return (
                <Pressable key={s} accessibilityRole="tab" accessibilityLabel={s === 'paper' ? 'Search this paper' : 'Search all papers'} accessibilityState={{ selected: on }} onPress={() => setScope(s)} className={`h-10 flex-1 items-center justify-center rounded-xl ${on ? 'bg-surface-container-lowest' : ''}`}>
                  <Text variant="label-md" weight={on ? '900' : '800'} style={{ color: on ? colors.primary : colors['on-surface-variant'] }}>
                    {s === 'paper' ? 'This paper' : 'All papers'}
                    {n !== null ? ` · ${n}` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      <ScrollView contentContainerClassName="gap-3 px-4 pb-8" keyboardShouldPersistTaps="handled">
        {result && text.trim().length >= 2 && result.years.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" accessibilityLabel="Year">
            {[null, ...result.years.slice().reverse()].map((y) => {
              const on = y === year;
              return (
                <Pressable
                  key={y ?? 'any'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setYear(y)}
                  className="h-10 justify-center rounded-full px-3.5"
                  style={{ backgroundColor: on ? colors['primary-container'] : colors['surface-container-lowest'], borderWidth: on ? 0 : 1, borderColor: colors['outline-variant'] }}
                >
                  <Text variant="label-md" weight={on ? '900' : '800'} style={{ color: on ? '#ffffff' : colors['on-surface'] }}>
                    {y ?? 'Any year'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {result && text.trim().length >= 2 && !year && result.years.length >= 3 ? (
          <View className="flex-row items-center gap-2.5 rounded-2xl bg-hero px-3.5 py-3">
            <Icon name="repeat" size={24} color="#fdc73a" />
            <View className="flex-1">
              <Text variant="body-md" weight="900" style={{ color: '#ffffff' }}>
                Came up in {result.years.length} different years
              </Text>
              <Text variant="body-sm" style={{ color: '#dee0ff' }}>
                {result.years[0]}–{result.years[result.years.length - 1]}, in {result.papers} scanned paper{result.papers === 1 ? '' : 's'}
              </Text>
            </View>
          </View>
        ) : null}

        {busy && !result ? <ActivityIndicator color={colors.primary} /> : null}
        {problem ? <ScanState image={images.offline} title="Search is not available" body={problem} /> : null}

        {!text.trim() && !problem ? (
          favourites.length ? (
            <View className="gap-2">
              <Text variant="label-md" weight="900" className="tracking-widest text-on-surface-variant">
                YOUR FAVOURITES
              </Text>
              {favourites.slice(0, 30).map((f) => (
                <Pressable key={f.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/smartscan-question', params: { id: String(f.id) } })} className="gap-1 rounded-2xl border border-outline-variant bg-surface-container-lowest p-3">
                  <Text variant="label-md" weight="900" className="text-on-surface-variant" numberOfLines={1}>
                    {f.paperTitle} · {f.number ? `Question ${f.number}` : 'Question'}
                  </Text>
                  <Text variant="body-sm" className="text-on-surface" numberOfLines={2}>
                    {plainMath(f.text)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <ScanState image={images.reading} title="Search past questions" body="Type a topic such as photosynthesis, integration or marketing. Words are matched in any form, across every scanned paper of your level." />
          )
        ) : null}

        {result && text.trim().length >= 2 ? (
          result.total === 0 ? (
            <ScanState image={images.thinking} title="No questions found" body="Try another word, or search all papers. Only papers that were scanned with SmartScan can be searched." />
          ) : (
            <>
              <Text variant="label-md" weight="900" className="tracking-widest text-on-surface-variant" accessibilityLiveRegion="polite">
                {result.total} QUESTION{result.total === 1 ? '' : 'S'} · BEST MATCH FIRST
              </Text>
              {result.items.map((h) => (
                <Pressable
                  key={h.question.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/smartscan-question', params: { id: String(h.question.id), paper: h.paper.id } })}
                  className="gap-1.5 rounded-[18px] border border-outline-variant bg-surface-container-lowest p-3.5"
                >
                  <View className="flex-row items-center gap-1.5">
                    {h.paper.year ? (
                      <View className="h-6 justify-center rounded-full px-2" style={{ backgroundColor: '#FFF1C9' }}>
                        <Text variant="label-md" weight="900" style={{ color: '#4a3800' }}>
                          {h.paper.year}
                        </Text>
                      </View>
                    ) : null}
                    <Text variant="label-md" weight="800" className="flex-1 text-on-surface-variant" numberOfLines={1}>
                      {[h.paper.paperNumber ? `Paper ${h.paper.paperNumber}` : h.paper.subject, questionTitle(h.question).replace('Question ', 'Q'), h.question.section ? `Section ${h.question.section}` : null].filter(Boolean).join(' · ')}
                    </Text>
                    {h.question.marks !== null ? (
                      <Text variant="label-md" className="text-on-surface-variant">
                        {h.question.marks} marks
                      </Text>
                    ) : null}
                  </View>
                  <Text variant="body-md" className="text-on-surface" numberOfLines={4}>
                    <Highlighted text={plainMath([h.question.text, ...h.question.parts.map((p) => `(${p.label}) ${p.text}`)].join(' '))} words={words} />
                  </Text>
                  <StatusLine status={h.question.status} />
                </Pressable>
              ))}
              {result.total > result.items.length ? (
                <Text variant="body-sm" className="text-center text-on-surface-variant">
                  Showing the best {result.items.length} of {result.total}. Add a word or pick a year to narrow it down.
                </Text>
              ) : null}
            </>
          )
        ) : null}
      </ScrollView>
    </View>
  );
}
