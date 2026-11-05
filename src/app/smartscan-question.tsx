import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { MathText } from '@/components/smartscan/MathText';
import { ReportSheet } from '@/components/smartscan/ReportSheet';
import { marksLabel, ScanState, StatusLine } from '@/components/smartscan/ScanParts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useScanFavourites } from '@/smartscan/favourites';
import { questionTitle, smartScanApi, SmartScanError, type ScanMeta, type ScanPaper, type ScanQuestion, type SearchHit } from '@/smartscan/api';
import { useReaderJump } from '@/smartscan/jump';
import { useAcademicProfile } from '@/store/academic';
import { colors } from '@/theme';

const LEVEL: Record<string, string> = { GCE_OL: 'O Level', GCE_AL: 'A Level', HND: 'HND', BTS: 'BTS' };

function Chip({ label, icon, tone = 'plain' }: { label: string; icon?: string; tone?: 'plain' | 'official' }) {
  const official = tone === 'official';
  return (
    <View className="h-7 flex-row items-center gap-1 rounded-full px-2.5" style={{ backgroundColor: official ? '#FFF1C9' : colors['surface-container'] }}>
      {icon ? <Icon name={icon} size={16} color={official ? '#4a3800' : colors['on-surface']} /> : null}
      <Text variant="label-md" weight={official ? '900' : '800'} style={{ color: official ? '#4a3800' : colors['on-surface'] }}>
        {label}
      </Text>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <View style={{ width: '50%', padding: 4 }}>
      <Pressable accessibilityRole="button" onPress={onPress} className="min-h-14 flex-row items-center gap-2 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3 active:opacity-90">
        <Icon name={icon} size={22} color={colors.tertiary} />
        <Text variant="body-md" weight="900" className="flex-1 text-on-surface">
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * One question in full: as printed (maths drawn, parts, marks), its diagrams, where it is in the paper, what Ollie can do
 * with it, the same skill in other years' papers, and the questions either side of it.
 */
export default function SmartScanQuestionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; paper?: string; from?: string }>();
  const id = Number.parseInt(params.id ?? '', 10);
  const path = useAcademicProfile().path;
  // What was loaded, tagged with the question it is for, so moving to another question shows it loading.
  const [entry, setEntry] = useState<{ id: number; data: { question: ScanQuestion; paper: ScanPaper; meta: ScanMeta } | null; problem: string | null } | null>(null);
  const [siblings, setSiblings] = useState<ScanQuestion[]>([]);
  const [relatedFor, setRelatedFor] = useState<{ id: number; items: SearchHit[] } | null>(null);
  const [report, setReport] = useState(false);
  const favourite = useScanFavourites((s) => s.items.some((f) => f.id === id));
  const toggle = useScanFavourites((s) => s.toggle);
  const data = !Number.isInteger(id) ? null : entry?.id === id ? entry.data : undefined;
  const problem = entry?.id === id ? entry.problem : null;
  const related = relatedFor?.id === id ? relatedFor.items : null;

  useEffect(() => {
    if (!Number.isInteger(id)) return;
    let live = true;
    smartScanApi
      .question(path, id)
      .then((r) => {
        if (!live) return;
        setEntry({ id, data: r, problem: null });
        smartScanApi.related(path, id).then((items) => live && setRelatedFor({ id, items }), () => live && setRelatedFor({ id, items: [] }));
        smartScanApi.questions(path, r.paper.id).then((q) => live && setSiblings(q.questions), () => {});
      })
      .catch((error) => {
        if (!live) return;
        setEntry({ id, data: null, problem: error instanceof SmartScanError ? error.message : 'Something went wrong. Please try again.' });
      });
    return () => {
      live = false;
    };
  }, [id, path]);

  const at = useMemo(() => siblings.findIndex((q) => q.id === id), [siblings, id]);
  const prev = at > 0 ? siblings[at - 1] : null;
  const next = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : null;
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));
  const go = (q: ScanQuestion) => router.replace({ pathname: '/smartscan-question', params: { id: String(q.id), paper: params.paper ?? '', from: params.from ?? '' } });
  const ask = (action: string) => router.push({ pathname: '/smartscan-ask', params: { id: String(id), action } });

  const openPage = (page: number) => {
    if (!data) return;
    if (params.from === 'reader' && router.canGoBack()) {
      useReaderJump.getState().jump(data.paper.id, page);
      router.back();
      return;
    }
    router.push({ pathname: '/paper-reader', params: { id: data.paper.id, page: String(page) } });
  };

  const body = () => {
    if (data === undefined) {
      return (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.primary} />
        </View>
      );
    }
    if (data === null) return <ScanState image={images.oops} title="This question could not be opened" body={problem ?? 'It is not available any more.'} />;
    const { question: q, paper } = data;
    const years = related ? [...new Set(related.map((h) => h.paper.year).filter((y): y is number => !!y))] : [];
    return (
      <ScrollView contentContainerClassName="gap-3.5 px-4 pb-8 pt-1">
        <View className="flex-row flex-wrap gap-1.5">
          <Chip label="Official" icon="verified" tone="official" />
          <Chip label={paper.subject} />
          <Chip label={marksLabel(q.marks)} />
          <Chip label={q.pageEnd > q.pageStart ? `Pages ${q.pageStart}–${q.pageEnd}` : `Page ${q.pageStart}`} />
        </View>

        <View className="gap-3 rounded-[20px] border border-outline-variant bg-surface-container-lowest p-4">
          <MathText text={q.text} math={q.hasMath} variant="body-lg" color={colors['on-surface']} />
          {q.parts.length ? (
            <View className="gap-2.5 border-l-[3px] border-primary-fixed pl-2.5">
              {q.parts.map((p) => (
                <View key={p.label} className="flex-row gap-2">
                  <Text variant="body-lg" weight="900" className="text-primary">
                    ({p.label})
                  </Text>
                  <View className="flex-1">
                    <MathText text={p.text} math={q.hasMath} variant="body-md" color={colors['on-surface']} />
                  </View>
                  {p.marks !== null ? (
                    <Text variant="label-md" className="text-on-surface-variant">
                      {p.marks}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
          {q.assets.map((a) => (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={`${a.caption ?? (a.kind === 'table' ? 'Table' : 'Diagram')} from page ${a.page}. Open full screen`}
              onPress={() => router.push({ pathname: '/smartscan-figure', params: { id: String(q.id), asset: String(a.id) } })}
              className="overflow-hidden rounded-2xl border border-surface-container-high bg-surface-container-low"
            >
              {a.url ? (
                <Image source={{ uri: a.url }} style={{ width: '100%', height: 170, backgroundColor: '#ffffff' }} contentFit="contain" />
              ) : (
                <View className="h-24 items-center justify-center bg-surface-container-lowest">
                  <Text variant="body-sm" className="text-on-surface-variant">
                    The picture could not be loaded. Open the page to see it.
                  </Text>
                </View>
              )}
              <View className="flex-row items-center gap-1.5 px-3 py-2">
                <Icon name="image" size={18} color={colors.primary} />
                <Text variant="label-md" weight="800" className="flex-1 text-on-surface">
                  {a.caption ?? (a.kind === 'table' ? 'Table' : 'Diagram')} · cropped from page {a.page}
                </Text>
                <Icon name="open_in_full" size={20} color={colors.primary} />
              </View>
            </Pressable>
          ))}
          <StatusLine status={q.status} />
        </View>

        <TactileButton label={`Open on page ${q.pageStart}`} tone="soft" leadingIcon="picture_as_pdf" onPress={() => openPage(q.pageStart)} fullWidth size="md" />

        <Text variant="label-md" weight="900" className="tracking-widest text-on-surface-variant">
          WORK ON THIS QUESTION
        </Text>
        <View className="flex-row flex-wrap" style={{ marginHorizontal: -4 }}>
          <Action icon="lightbulb" label="Give me a hint" onPress={() => ask('hint')} />
          <Action icon="menu_book" label="Explain it" onPress={() => ask('explain')} />
          <Action icon="account_tree" label="Break it down" onPress={() => ask('breakdown')} />
          <Action icon="calculate" label="Show a solution" onPress={() => ask('solve')} />
        </View>
        <TactileButton label="Practise this question" leadingIcon="edit_note" onPress={() => ask('practise')} fullWidth />

        {related && related.length ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => ask('related')}
            className="flex-row items-center gap-2.5 rounded-2xl bg-surface-container px-3.5 py-3"
          >
            <Icon name="history" size={22} color={colors.primary} />
            <View className="flex-1">
              <Text variant="body-md" weight="900" className="text-on-surface">
                Similar questions in {related.length} other paper{related.length === 1 ? '' : 's'}
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {years.length ? `From ${years.sort((a, b) => b - a).join(', ')}` : 'From other scanned papers'}
              </Text>
            </View>
            <Icon name="chevron_right" size={20} color={colors.primary} />
          </Pressable>
        ) : null}

        <Pressable accessibilityRole="button" onPress={() => setReport(true)} className="h-11 flex-row items-center justify-center gap-1.5">
          <Icon name="flag" size={18} color={colors['on-surface-variant']} />
          <Text variant="label-md" weight="800" className="text-on-surface-variant">
            Something wrong with this question? Tell us
          </Text>
        </Pressable>

        {siblings.length > 1 && at >= 0 ? (
          <View className="flex-row gap-2">
            <Pressable accessibilityRole="button" disabled={!prev} onPress={() => prev && go(prev)} className="h-12 flex-1 flex-row items-center justify-center gap-1 rounded-2xl border border-outline-variant bg-surface-container-lowest" style={{ opacity: prev ? 1 : 0.4 }}>
              <Icon name="chevron_left" size={20} color={colors['on-surface']} />
              <Text variant="label-lg" weight="900" className="text-on-surface">
                {prev ? questionTitle(prev) : 'First'}
              </Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!next} onPress={() => next && go(next)} className="h-12 flex-1 flex-row items-center justify-center gap-1 rounded-2xl border border-outline-variant bg-surface-container-lowest" style={{ opacity: next ? 1 : 0.4 }}>
              <Text variant="label-lg" weight="900" className="text-on-surface">
                {next ? questionTitle(next) : 'Last'}
              </Text>
              <Icon name="chevron_right" size={20} color={colors['on-surface']} />
            </Pressable>
          </View>
        ) : null}
        <ReportSheet path={path} questionId={q.id} visible={report} onClose={() => setReport(false)} />
      </ScrollView>
    );
  };

  const q = data?.question;
  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="flex-row items-center gap-2 px-4 pb-2 pt-1">
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} className="h-12 w-12 items-center justify-center rounded-2xl bg-surface-container">
          <Icon name="arrow_back_ios_new" size={22} color={colors['on-surface']} />
        </Pressable>
        <View className="min-w-0 flex-1">
          {data ? (
            <Text variant="label-md" weight="900" className="tracking-widest text-on-surface-variant" numberOfLines={1}>
              {[q?.section ? `SECTION ${q.section.toUpperCase()}` : null, data.paper.year, LEVEL[data.paper.academicPath], data.paper.paperNumber ? `PAPER ${data.paper.paperNumber}` : null].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
          <Text variant="headline-sm" className="text-on-surface" accessibilityRole="header" numberOfLines={1}>
            {q ? questionTitle(q) : 'Question'}
          </Text>
        </View>
        {data ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={favourite ? 'Remove from favourites' : 'Add to favourites'}
            accessibilityState={{ selected: favourite }}
            onPress={() => toggle({ id: data.question.id, paperId: data.paper.id, paperTitle: data.paper.title, number: data.question.number, text: data.question.text })}
            className="h-12 w-12 items-center justify-center rounded-2xl bg-surface-container"
          >
            <Icon name={favourite ? 'star_rate' : 'star'} size={22} color={favourite ? '#c98a00' : colors.primary} />
          </Pressable>
        ) : null}
      </View>
      {body()}
    </View>
  );
}
