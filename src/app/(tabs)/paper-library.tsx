import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { QuietLink, SoftRow, RowCard, SoftState, SubjectPic } from '@/components/exam-centre/ExamParts';
import { Btn, Col, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard, TopRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { BigSeg, CarryOnCard, DropBook, Plank, ShelfBack, ShelfOllie, Spine, TickDot } from '@/components/library/Booklet';
import { PhoneShelf } from '@/components/library/PhoneShelf';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { rememberPaper } from '@/exam-centre/catalogue';
import { useT } from '@/i18n';
import type { LibraryPaper } from '@/library/api';
import { carryOnWith, shelvesOf, shortTitle, spineLook, type ShelfOf } from '@/library/shelf';
import { useLibraryActions } from '@/library/useLibraryActions';
import { useShelf } from '@/library/useShelf';
import { usePaperWork } from '@/library/work';
import { useAcademicProfile } from '@/store/academic';
import { useOnceMoment } from '@/store/appMoments';

/**
 * The past-paper shelf (canvas "BoshPlus Past Papers redesign"): the real exam papers of the student's own path as booklets
 * on wooden shelves, one shelf for each subject. A pale booklet is not on the phone yet, a full one is; the ribbon marks the one
 * being read and the star a finished one. "On my phone" is what opens with no connection. A hidden tab, so the tab bar stays.
 */

/** Booklets that drop in one by one, the first time the shelf is seen. The rest are simply there. */
const DROPS = 12;

export default function PaperLibraryScreen() {
  const router = useRouter();
  const t = useT();
  const s = soft();
  const p = kp();
  const profile = useAcademicProfile();
  const path = profile.path;
  const actions = useLibraryActions(path);
  const { local, premium } = actions;
  const work = usePaperWork((w) => w.papers);
  // Kept in the address, so a link to "On my phone" works even when this tab is already open.
  const view = useLocalSearchParams<{ view?: string }>().view === 'phone' ? 'phone' : 'all';
  const setView = (v: 'all' | 'phone') => router.setParams({ view: v });
  const [mine, setMine] = useState(!!profile.specialization);
  const shelf = useShelf(path, mine && profile.specialization ? profile.specialization : null);
  const [arriving] = useOnceMoment('papers:shelf');

  const carry = carryOnWith(local.papers, work, premium);
  const readingId = carry?.paper.id ?? null;
  // What is on the phone always has a place on the shelf, even when the library no longer lists it or cannot be reached.
  const shelves = shelvesOf([...shelf.papers, ...local.papers.map((l) => l.paper)], readingId);
  const offline = shelf.error?.code === 'offline';
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));
  const open = (paper: LibraryPaper) => {
    rememberPaper(paper);
    router.push({ pathname: '/exam-paper', params: { id: paper.id } });
  };

  let place = 0;
  const shelfRow = (sh: ShelfOf, first: boolean) => {
    const saved = sh.papers.filter((x) => actions.localById.has(x.id)).length;
    const count = shelf.error ? t('shelf.nOpen', { n: saved }) : shelf.more ? t('shelf.nSaved', { n: saved }) : t('shelf.nOf', { n: saved, total: sh.papers.length });
    const withOllie = first && sh.papers.length <= 4;
    return (
      <Col key={sh.key} gap={6}>
        <Row gap={9} style={{ minHeight: 34 }}>
          <SubjectPic subjectId={sh.subjectId} name={sh.name} size={32} />
          <T size={17} lh={22} w="900" accessibilityRole="header" numberOfLines={2} style={{ flex: 1 }}>
            {sh.name}
          </T>
          <Row gap={5} accessible accessibilityLabel={t('shelf.countA11y', { n: saved, total: sh.papers.length })}>
            <TickDot size={17} color="#11803c" ink="#ffffff" />
            <T size={14} lh={19} w="700" color={p.sub}>
              {count}
            </T>
          </Row>
        </Row>
        <View>
          <ShelfBack>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'flex-end', gap: 6, paddingLeft: 12, paddingRight: withOllie ? 96 : 12, minHeight: 112 }}>
              {sh.papers.map((paper) => {
                const i = place++;
                const state = actions.stateOf(paper);
                const look = spineLook(state, work[paper.id], paper.id === readingId);
                return (
                  <DropBook key={paper.id} index={i} play={arriving && i < DROPS}>
                    <Spine paper={paper} look={look} away={offline && (look === 'pale' || look === 'locked')} onPress={() => open(paper)} />
                  </DropBook>
                );
              })}
            </ScrollView>
            {withOllie ? <ShelfOllie play={arriving} /> : null}
          </ShelfBack>
          <Plank />
        </View>
      </Col>
    );
  };

  const all = () => {
    if (shelf.loading && !shelves.length) return <LoadingShelves />;
    return (
      <Col gap={20}>
        {offline ? (
          <SoftCard style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
            <Row gap={14}>
              <AnimatedOllie move="offline" height={96} />
              <Col gap={3} f1>
                <T size={19} lh={25} w="900" accessibilityRole="header">
                  {t('shelf.offTitle')}
                </T>
                <T lh={21} w="700" color={p.sub}>
                  {t(local.papers.length ? 'shelf.offBody' : 'shelf.offNothing')}
                </T>
                <QuietLink label={t('library.tryAgain')} color={s.ink} onPress={shelf.reload} />
              </Col>
            </Row>
          </SoftCard>
        ) : shelf.error ? (
          <SoftState image={images.oops} title={shelf.error.message}>
            <Btn tone="violet" label={t('library.tryAgain')} onPress={shelf.reload} />
          </SoftState>
        ) : null}
        {!shelf.loading && !shelf.error && !shelves.length ? (
          mine ? (
            <SoftState image={images.thinking} title={t('shelf.noneMine')}>
              <Btn tone="violet" label={t('shelf.seeAll', { short: pathInfo(path).short })} onPress={() => setMine(false)} />
            </SoftState>
          ) : (
            <EmptyShelf short={pathInfo(path).short} onAi={() => router.navigate({ pathname: '/past-questions', params: { section: 'exams', source: 'ai' } })} />
          )
        ) : null}
        {shelves.map((sh, i) => shelfRow(sh, i === 0))}
        {shelf.more ? <Btn tone="lilac" label={shelf.moreBusy ? t('library.loading') : t('library.more')} disabled={shelf.moreBusy} onPress={shelf.more} /> : null}
        {profile.specialization && shelves.length ? <QuietLink label={mine ? t('shelf.seeAll', { short: pathInfo(path).short }) : t('shelf.onlyMine')} color={s.ink} onPress={() => setMine((m) => !m)} /> : null}
      </Col>
    );
  };

  return (
    <Screen bottomPad={24} background={s.page}>
      <TopRow>
        <RoundBtn icon="arrow_back" label={t('qr.back')} onPress={back} />
        <T k="h3" size={20} lh={26} w="900" center accessibilityRole="header" style={{ flex: 1 }}>
          {t('shelf.title')}
        </T>
        <RoundBtn icon="search" label={t('library.searchA11y')} onPress={() => router.push('/paper-search')} />
      </TopRow>
      <View style={{ paddingHorizontal: 16, gap: 20 }}>
        {carry && view === 'all' ? (
          <Rise>
            <CarryOnCard title={shortTitle(carry.paper)} button={carry.lastPage && carry.pageCount ? t('shelf.pageOf', { page: carry.lastPage, total: carry.pageCount }) : t('shelf.openPaper')} onPress={() => actions.openReader(carry.paper)} />
          </Rise>
        ) : null}
        <BigSeg
          label={t('shelf.title')}
          value={view}
          onChange={setView}
          items={[
            { key: 'all', label: t('shelf.all') },
            { key: 'phone', label: local.papers.length ? t('shelf.phoneN', { n: local.papers.length }) : t('shelf.phone') },
          ]}
        />
        {view === 'all' ? all() : <PhoneShelf path={path} actions={actions} onOpen={open} onBrowse={() => setView('all')} />}
      </View>
    </Screen>
  );
}

/** Two shelves with their booklets still on the way. */
function LoadingShelves() {
  const t = useT();
  const s = soft();
  return (
    <View accessible accessibilityLabel={t('hnd.loadingPapers')} style={{ gap: 26, paddingTop: 34 }}>
      {[5, 3].map((n) => (
        <View key={n}>
          <ShelfBack>
            <Row gap={6} style={{ alignItems: 'flex-end', paddingHorizontal: 12 }}>
              {Array.from({ length: n }, (_, i) => (
                <View key={i} style={{ width: 46, height: 84 + ((i * 7) % 15), borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: s.track, opacity: 0.8 }} />
              ))}
            </Row>
          </ShelfBack>
          <Plank />
        </View>
      ))}
    </View>
  );
}

/** Nothing on this path yet: two empty shelves, why, and Ollie's own papers. */
function EmptyShelf({ short, onAi }: { short: string; onAi: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <Col gap={22}>
      <View>
        <ShelfBack>
          <Svg width={60} height={50} viewBox="0 0 60 50" style={{ position: 'absolute', right: 0, top: 0 }}>
            <Path d="M60 0L10 4M60 0L26 34M60 0L54 46M18 3C22 16 32 22 34 26 42 28 50 34 55 40M34 2c2 8 8 12 10 14 6 2 10 6 12 10" fill="none" stroke="#b9a6f2" strokeWidth={2} />
          </Svg>
          <Image source={images.emptyFolder} contentFit="contain" style={{ width: 122, height: 116, alignSelf: 'center' }} accessible={false} accessibilityIgnoresInvertColors />
        </ShelfBack>
        <Plank />
      </View>
      <View>
        <ShelfBack />
        <Plank />
      </View>
      <Col gap={10} style={{ alignItems: 'center', paddingTop: 6 }}>
        <T size={22} lh={28} w="900" center accessibilityRole="header">
          {t('shelf.emptyTitle', { short })}
        </T>
        <T size={16} lh={24} w="700" center color={p.sub}>
          {t('shelf.emptyBody')}
        </T>
      </Col>
      <RowCard>
        <SoftRow first pic={<ArtIcon name="exam-ai-write" size={46} />} title={t('shelf.aiTitle')} sub={t('shelf.aiBody')} onPress={onAi} />
      </RowCard>
    </Col>
  );
}
