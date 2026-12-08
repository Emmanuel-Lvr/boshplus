import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Hdr, Ico, IconBtn, KCard, KPill, LinkBtn, Ms, Row, T, kp } from '@/components/kit';
import { MathText } from '@/components/smartscan/MathText';
import { ReportSheet } from '@/components/smartscan/ReportSheet';
import { marksLabel, ScanState, StatusLine } from '@/components/smartscan/ScanParts';
import { ArtIcon, type ArtName, ICON_ART } from '@/components/ui/ArtIcon';
import { Text } from '@/components/ui/Text';
import { useScanFavourites } from '@/smartscan/favourites';
import { questionTitle, smartScanApi, SmartScanError, type ScanMeta, type ScanPaper, type ScanQuestion, type SearchHit } from '@/smartscan/api';
import { useReaderJump } from '@/smartscan/jump';
import { useAcademicProfile } from '@/store/academic';
import { colors } from '@/theme';

const LEVEL: Record<string, string> = { GCE_OL: 'O Level', GCE_AL: 'A Level', HND: 'HND', BTS: 'BTS' };

function Action({ icon, art, tone, label, hint, onPress }: { icon: string; art?: ArtName; tone: 'gold' | 'violet' | 'blue' | 'mint'; label: string; hint: string; onPress: () => void }) {
  const p = kp();
  return (
    <View style={{ width: '50%', padding: 6 }}>
      <KCard tight onPress={onPress} accessibilityLabel={label} style={{ gap: 6, minHeight: 104 }}>
        {art ? <ArtIcon name={art} size={40} /> : <Ico size="sm" tone={tone} icon={icon} />}
        <T w="800">{label}</T>
        <T k="sm" color={p.sub}>
          {hint}
        </T>
      </KCard>
    </View>
  );
}

/**
 * One question in full: as printed (maths drawn, parts, marks), its diagrams, where it is in the paper, what Ollie can do
 * with it, the same skill in other years' papers, and the questions either side of it.
 */
export default function SmartScanQuestionScreen() {
  const router = useRouter();
  const p = kp();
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
      <ScrollView contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingBottom: 32, paddingTop: 4 }}>
        <Row gap={6} wrap>
          <KPill tone="mint" icon="verified" art={ICON_ART['ui-official']} label="Official" upper />
          <KPill tone="blue" label={paper.subject} upper />
          <KPill label={marksLabel(q.marks)} upper />
          <KPill label={q.pageEnd > q.pageStart ? `Pages ${q.pageStart}–${q.pageEnd}` : `Page ${q.pageStart}`} upper />
        </Row>

        <KCard style={{ gap: 12 }}>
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
                <Ms name="image" size={18} color={colors.primary} />
                <Text variant="label-md" weight="800" className="flex-1 text-on-surface">
                  {a.caption ?? (a.kind === 'table' ? 'Table' : 'Diagram')} · cropped from page {a.page}
                </Text>
                <Ms name="open_in_full" size={20} color={colors.primary} />
              </View>
            </Pressable>
          ))}
          <StatusLine status={q.status} />
          <LinkBtn icon="picture_as_pdf" label={`Open on page ${q.pageStart}`} onPress={() => openPage(q.pageStart)} />
        </KCard>

        <Row gap={8}>
          <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 32, height: 32, borderRadius: 16 }} accessibilityIgnoresInvertColors />
          <T k="tag" color={p.violetInk}>
            WORK ON THIS QUESTION
          </T>
        </Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, marginTop: -8 }}>
          <Action icon="lightbulb" art="ui-hint" tone="gold" label="Give me a hint" hint="A nudge, not the answer." onPress={() => ask('hint')} />
          <Action icon="menu_book" art="icon-explain" tone="violet" label="Explain it" hint="The idea behind it." onPress={() => ask('explain')} />
          <Action icon="format_list_numbered" art="ask-breakdown" tone="blue" label="Break it down" hint="Small steps to follow." onPress={() => ask('breakdown')} />
          <Action icon="task_alt" art="ask-solve" tone="mint" label="Show a solution" hint="The full working." onPress={() => ask('solve')} />
        </View>
        <Btn tone="gold" icon="edit_note" label="Practise this question" onPress={() => ask('practise')} />

        {related && related.length ? (
          <KCard tight onPress={() => ask('related')} accessibilityLabel={`Similar questions in ${related.length} other paper${related.length === 1 ? '' : 's'}`}>
            <Row gap={12}>
              <Ms name="history" color={p.primary} />
              <Col f1>
                <T w="800">
                  Similar questions in {related.length} other paper{related.length === 1 ? '' : 's'}
                </T>
                <T k="sm" color={p.sub}>
                  {years.length ? `From ${years.sort((a, b) => b - a).join(', ')}` : 'From other scanned papers'}
                </T>
              </Col>
              <Ms name="chevron_right" color={p.mute} />
            </Row>
          </KCard>
        ) : null}

        <LinkBtn center icon="flag" color={p.sub} label="Something wrong with this question? Tell us" onPress={() => setReport(true)} />

        {siblings.length > 1 && at >= 0 ? (
          <Row gap={8}>
            <View style={{ flex: 1 }}>
              <Btn tone="ghost" icon="chevron_left" disabled={!prev} label={prev ? questionTitle(prev) : 'First'} onPress={() => prev && go(prev)} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn tone="ghost" trailingIcon="chevron_right" disabled={!next} label={next ? questionTitle(next) : 'Last'} onPress={() => next && go(next)} />
            </View>
          </Row>
        ) : null}
        <ReportSheet path={path} questionId={q.id} visible={report} onClose={() => setReport(false)} />
      </ScrollView>
    );
  };

  const q = data?.question;
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <Hdr
        onBack={back}
        backLabel="Back"
        right={
          <Row gap={4} f1 style={{ flex: 1 }}>
            <Col f1 style={{ paddingLeft: 4 }}>
              <T k="h3" accessibilityRole="header" numberOfLines={1}>
                {q ? questionTitle(q) : 'Question'}
              </T>
              {data ? (
                <T k="tag" color={p.sub} numberOfLines={1}>
                  {[q?.section ? `SECTION ${q.section.toUpperCase()}` : null, data.paper.year, LEVEL[data.paper.academicPath], data.paper.paperNumber ? `PAPER ${data.paper.paperNumber}` : null].filter(Boolean).join(' · ')}
                </T>
              ) : null}
            </Col>
            {data ? (
              <IconBtn
                icon="star"
                fill={favourite}
                color={favourite ? '#FFC93C' : p.mute}
                label={favourite ? 'Remove from favourites' : 'Add to favourites'}
                onPress={() => toggle({ id: data.question.id, paperId: data.paper.id, paperTitle: data.paper.title, number: data.question.number, text: data.question.text })}
              />
            ) : null}
          </Row>
        }
      />
      {body()}
    </View>
  );
}
