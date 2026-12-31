import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Chips, RowCard, SoftRow, SoftState, softField } from '@/components/exam-centre/ExamParts';
import { Btn, Col, IconBtn, K, Ms, Row, SearchBox, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftChip } from '@/components/kit/SoftParts';
import { MiniCover, TickDot } from '@/components/library/Booklet';
import { BUTTON_LABEL, statusLine } from '@/components/library/PaperLibraryUi';
import { SwapIn } from '@/components/ui/motion';
import { rememberPaper, searchTerm } from '@/exam-centre/catalogue';
import { useT } from '@/i18n';
import { libraryApi, type LibraryPaper } from '@/library/api';
import { findPapers } from '@/library/shelf';
import type { RowState } from '@/library/state';
import { useLibraryActions } from '@/library/useLibraryActions';
import { useShelfCache } from '@/library/useShelf';
import { useAcademicProfile } from '@/store/academic';

/**
 * Finds a past paper by its subject, year or code. The shelf the phone remembers answers at once, with no connection too; the
 * library adds what the shelf does not hold. A second search looks inside the questions Ollie has read.
 */
export default function PaperSearchScreen() {
  const t = useT();
  const s = soft();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const path = useAcademicProfile().path;
  const actions = useLibraryActions(path);
  const cache = useShelfCache();
  const [query, setQuery] = useState('');
  const [year, setYear] = useState<number | undefined>();
  const [remote, setRemote] = useState<{ key: string; items: LibraryPaper[] }>({ key: '', items: [] });
  const q = searchTerm(query);
  const key = `${path}|${q ?? ''}|${year ?? ''}`;

  // Typing settles for 400 ms before the library is asked.
  useEffect(() => {
    if (!q && !year) return;
    let live = true;
    const timer = setTimeout(() => {
      libraryApi.papers(path, { q, year }, null, 50).then(
        (page) => live && setRemote({ key, items: page.items }),
        () => live && setRemote({ key, items: [] }),
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [path, q, year, key]);

  const known = useMemo(() => {
    const all = [...(cache.path === path ? cache.items : []), ...actions.local.papers.map((l) => l.paper)];
    return [...new Map(all.map((x) => [x.id, x])).values()];
  }, [cache.items, cache.path, path, actions.local.papers]);
  const years = useMemo(() => [...new Set(known.map((x) => x.year).filter((y): y is number => !!y))].sort((a, b) => b - a), [known]);
  const asked = !!q || !!year;
  const found = useMemo(() => {
    if (!asked) return [];
    const here = findPapers(known, q ?? '', year);
    const ids = new Set(here.map((x) => x.id));
    return [...here, ...(remote.key === key ? remote.items.filter((x) => !ids.has(x.id)) : [])];
  }, [asked, known, q, year, remote, key]);
  const looking = asked && remote.key !== key;

  const open = (paper: LibraryPaper) => {
    rememberPaper(paper);
    router.push({ pathname: '/exam-paper', params: { id: paper.id } });
  };
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paper-library'));

  return (
    <View style={{ flex: 1, backgroundColor: s.page, paddingTop: insets.top }}>
      <Row gap={10} style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 }}>
        <RoundBtn icon="arrow_back" label={t('qr.back')} onPress={back} />
        <View style={{ flex: 1 }}>
          <SearchBox
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder={t('library.search')}
            accessibilityLabel={t('library.searchA11y')}
            returnKeyType="search"
            autoCorrect={false}
            style={softField()}
            right={query ? <IconBtn icon="close" label={t('papers.clearSearch')} onPress={() => setQuery('')} size={24} /> : undefined}
          />
        </View>
      </Row>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: insets.bottom + 32, gap: 18 }}>
        {years.length > 1 ? (
          <Chips>
            <SoftChip label={t('psearch.anyYear')} on={!year} onPress={() => setYear(undefined)} />
            {years.map((y) => (
              <SoftChip key={y} label={String(y)} on={y === year} onPress={() => setYear(y === year ? undefined : y)} />
            ))}
          </Chips>
        ) : null}
        <Row gap={8} accessibilityLiveRegion="polite">
          <T size={17} lh={22} w="900" style={{ flex: 1 }}>
            {!asked ? t('psearch.type') : found.length === 1 ? t('papers.countOne') : found.length ? t('papers.count', { n: found.length }) : looking ? t('library.loading') : t('psearch.none')}
          </T>
          {looking ? <ActivityIndicator size="small" color={K.violet} /> : null}
        </Row>
        {found.length ? (
          <RowCard>
            {found.map((paper, i) => {
              const state = actions.stateOf(paper);
              return (
                <SwapIn key={paper.id}>
                  <Hit paper={paper} state={state} first={i === 0} onOpen={() => open(paper)} onAct={() => actions.act(paper, state)} />
                </SwapIn>
              );
            })}
          </RowCard>
        ) : asked && !looking ? (
          <SoftState image={images.search} title={t('psearch.noneTitle')} body={t('psearch.noneBody')}>
            {year ? <Btn tone="lilac" label={t('psearch.anyYear')} onPress={() => setYear(undefined)} /> : null}
          </SoftState>
        ) : null}
        <RowCard>
          <SoftRow
            first
            pic={<Image source={images.search} contentFit="contain" style={{ width: 46, height: 56 }} accessible={false} accessibilityIgnoresInvertColors />}
            title={t('psearch.inside')}
            sub={q ? t('psearch.insideFor', { q }) : t('psearch.insideBody')}
            onPress={() => router.push({ pathname: '/smartscan-search', params: q ? { q } : {} })}
          />
        </RowCard>
      </ScrollView>
    </View>
  );
}

function Hit({ paper, state, first, onOpen, onAct }: { paper: LibraryPaper; state: RowState; first: boolean; onOpen: () => void; onAct: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const onPhone = state.kind === 'read' || state.kind === 'update';
  const note = state.kind === 'failed' || state.kind === 'waiting' || state.kind === 'expired' ? statusLine(state, t) : null;
  return (
    <Row gap={8} style={{ minHeight: 96, borderTopWidth: first ? 0 : 1.5, borderTopColor: s.line }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${paper.title}. ${onPhone ? t('xn.saved') : ''}`} onPress={onOpen} style={{ flex: 1, minWidth: 0 }}>
        {({ pressed }) => (
          <Row gap={14} style={{ paddingVertical: 12, opacity: pressed ? 0.6 : 1 }}>
            <MiniCover paper={paper} faint={!onPhone} />
            <Col f1>
              <T size={16} lh={21} w="900" numberOfLines={2}>
                {paper.subject || paper.title}
              </T>
              <T size={14} lh={19} w="700" color={p.sub} numberOfLines={2}>
                {note?.text ?? [paper.year, paper.paperNumber ? t('library.paperN', { n: paper.paperNumber }) : null, paper.pages ? (paper.pages === 1 ? t('library.pageOne') : t('library.pages', { n: paper.pages })) : null].filter(Boolean).join(' · ')}
              </T>
            </Col>
          </Row>
        )}
      </Pressable>
      {onPhone ? (
        <Row gap={5}>
          <TickDot size={20} color="#11803c" ink="#ffffff" />
          <T size={14} lh={19} w="900" color={s.doneInk}>
            {t('xn.saved')}
          </T>
        </Row>
      ) : state.kind === 'downloading' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('library.btn.cancel')}: ${paper.title}`} onPress={onAct} style={{ minWidth: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <T size={14} lh={19} w="900" color={s.ink}>{`${state.pct}%`}</T>
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t(BUTTON_LABEL[state.kind])}: ${paper.title}`} onPress={onAct}>
          {({ pressed }) => (
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: s.track, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 }}>
              <Ms name={state.kind === 'failed' ? 'refresh' : state.kind === 'waiting' ? 'schedule' : state.kind === 'locked' || state.kind === 'expired' ? 'lock' : 'download'} size={22} color={s.ink} />
            </View>
          )}
        </Pressable>
      )}
    </Row>
  );
}
