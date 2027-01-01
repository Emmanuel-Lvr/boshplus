import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import type { AcademicPath } from '@/academic/types';
import { images } from '@/assets';
import { QuietLine, RowCard, SoftRow, SoftState } from '@/components/exam-centre/ExamParts';
import { Btn, Col, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { formatSize, libraryApi, type LibraryPaper, type PaperCheck } from '@/library/api';
import type { RowState } from '@/library/state';
import { shortTitle } from '@/library/shelf';
import type { useLibraryActions } from '@/library/useLibraryActions';
import { usePaperWork, type PaperWork } from '@/library/work';

import { BookCover, coverFor, Ribbon, SavingCover, Seal } from './Booklet';

/** "On my phone": the booklets that open with no connection, how far each one is, and a way to throw some out. */
export function PhoneShelf({ path, actions, onOpen, onBrowse }: { path: AcademicPath; actions: ReturnType<typeof useLibraryActions>; onOpen: (p: LibraryPaper) => void; onBrowse: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { local } = actions;
  const work = usePaperWork((w) => w.papers);
  const [tidy, setTidy] = useState(false);
  const [checks, setChecks] = useState<Record<string, PaperCheck>>({});

  // Ask, when online, whether a paper has a newer copy or was taken out of the library.
  const ids = local.papers.map((l) => l.paper.id).join(',');
  useEffect(() => {
    if (!ids) return;
    let live = true;
    libraryApi.check(path, ids.split(',')).then(
      (items) => live && setChecks(Object.fromEntries(items.map((c) => [c.id, c]))),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [path, ids]);

  const more = (
    <RowCard>
      <SoftRow first pic={<ArtIcon name="icon-saved" size={42} />} title={t('studyLibrary.title')} sub={t('shelf.libraryRow')} onPress={() => router.push('/study-library')} />
    </RowCard>
  );
  const papers = [...local.papers.map((l) => l.paper), ...local.queue.filter((q) => !actions.localById.has(q.paper.id)).map((q) => q.paper)];
  if (local.error) return <SoftState image={images.oops} title={local.error} />;
  if (!papers.length)
    return local.ready ? (
      <Col gap={20}>
        <SoftState image={images.emptyFolder} title={t('library.nothing')} body={t('library.phoneNote')}>
          <Btn tone="violet" label={t('shelf.browse')} trailingIcon="arrow_forward" onPress={onBrowse} />
        </SoftState>
        {more}
      </Col>
    ) : null;

  const withCheck = (paper: LibraryPaper) => {
    const c = checks[paper.id];
    return c?.status === 'published' && c.version && c.version > paper.version ? { ...paper, version: c.version } : paper;
  };
  const updates = local.papers.map((l) => withCheck(l.paper)).filter((x) => actions.stateOf(x).kind === 'update');
  const gone = local.papers.filter((l) => checks[l.paper.id]?.status === 'gone');
  const closed = local.papers.filter((l) => actions.stateOf(l.paper).kind === 'expired').length;
  const bytes = local.papers.reduce((n, l) => n + l.paper.bytes, 0);
  // Three to a row, a little smaller on a narrow phone.
  const cover = Math.min(98, Math.floor((width - 32 - 12 - 2 * 14) / 3));
  const gap = Math.max(14, Math.min(28, Math.floor((width - 32 - 12 - cover * 3) / 2)));

  return (
    <Col gap={20}>
      {local.papers.length ? (
        <SoftCard style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
          <Row gap={12}>
            <ArtIcon name="icon-offline-ready" size={44} />
            <Col f1>
              <T size={16} lh={21} w="900">
                {t('shelf.noNet')}
              </T>
              <T size={14} lh={19} w="700" color={p.sub}>
                {t(local.papers.length === 1 ? 'shelf.spaceOne' : 'shelf.space', { n: local.papers.length, size: formatSize(bytes) })}
              </T>
            </Col>
          </Row>
        </SoftCard>
      ) : null}

      {closed ? (
        <RowCard>
          <SoftRow first pic={<ArtIcon name="ui-crown" size={42} />} title={t('ended.title')} sub={t(closed === 1 ? 'ended.rowOne' : 'ended.row', { n: closed })} onPress={() => router.push('/premium')} />
        </RowCard>
      ) : null}

      <Col gap={10}>
        <Row gap={8}>
          <T size={19} lh={24} w="900" accessibilityRole="header" style={{ flex: 1 }}>
            {t('shelf.mine')}
          </T>
          {local.papers.length ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(tidy ? 'shelf.tidyDone' : 'shelf.tidy')}
              accessibilityState={{ selected: tidy }}
              onPress={() => {
                haptic.select();
                setTidy((on) => !on);
              }}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
            >
              <T w="900" lh={20} color={s.ink}>
                {t(tidy ? 'shelf.tidyDone' : 'shelf.tidy')}
              </T>
            </Pressable>
          ) : null}
        </Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap: 20, paddingHorizontal: 6, paddingTop: 4 }}>
          {papers.map((paper, i) => (
            <PhoneBook key={paper.id} paper={paper} width={cover} index={i} state={actions.stateOf(paper)} work={work[paper.id]} tidy={tidy && actions.localById.has(paper.id)} onPress={() => onOpen(withCheck(paper))} onDelete={() => actions.askDelete(paper)} />
          ))}
        </View>
      </Col>

      {updates.map((paper) => (
        <SoftCard key={paper.id} style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
          <Row gap={12}>
            <Ms name="sync" size={26} color={s.ink} />
            <Col f1>
              <T size={16} lh={21} w="900">
                {t('shelf.newCopy')}
              </T>
              <T size={14} lh={19} w="700" color={p.sub}>
                {shortTitle(paper)}
              </T>
            </Col>
            <Btn sm tone="lilac" label={t('shelf.getIt')} accessibilityLabel={`${t('shelf.getIt')}: ${paper.title}`} onPress={() => actions.act(paper, actions.stateOf(paper), paper.version)} />
          </Row>
        </SoftCard>
      ))}
      {gone.map((l) => (
        <QuietLine key={l.paper.id} art="ui-flag">{`${shortTitle(l.paper)}. ${t('library.gone')}`}</QuietLine>
      ))}
      {more}
    </Col>
  );
}

function PhoneBook({ paper, state, work, width, index, tidy, onPress, onDelete }: { paper: LibraryPaper; state: RowState; work?: PaperWork; width: number; index: number; tidy: boolean; onPress: () => void; onDelete: () => void }) {
  const t = useT();
  const p = kp();
  const height = Math.round(width * 1.265);
  const local = 'local' in state ? state.local : null;
  const line =
    state.kind === 'expired'
      ? t('ended.closed')
      : state.kind === 'downloading'
        ? t('shelf.savingPct', { n: state.pct })
        : state.kind === 'waiting'
          ? t('library.status.waiting')
          : state.kind === 'failed'
            ? t('shelf.stopped')
            : work?.doneAt
              ? t('shelf.finished')
              : local?.lastOpenedAt
                ? local.lastPage && local.pageCount
                  ? t('shelf.pageOf', { page: local.lastPage, total: local.pageCount })
                  : t('shelf.opened')
                : t('shelf.notOpened');
  const reading = !!local?.lastOpenedAt && !work?.doneAt && state.kind !== 'expired';
  return (
    <Wobble on={tidy} index={index} style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${paper.title}. ${line}`}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
      >
        {({ pressed }) => (
          <View style={{ opacity: pressed ? 0.75 : 1 }}>
            {state.kind === 'downloading' ? <SavingCover paper={paper} pct={state.pct} width={width} height={height} /> : <BookCover {...coverFor(paper)} width={width} height={height} faint={state.kind === 'waiting' || state.kind === 'failed'} />}
            {reading ? <Ribbon width={13} height={32} style={{ position: 'absolute', right: 12, top: -7 }} /> : null}
            {state.kind === 'expired' ? (
              <View style={{ position: 'absolute', left: -3, right: -9, top: height * 0.42, height: 22, borderRadius: 3, backgroundColor: '#FFC93C', alignItems: 'center', justifyContent: 'center' }}>
                <Ms name="lock" size={16} color="#4a3700" fill />
              </View>
            ) : null}
            {work?.doneAt && state.kind !== 'expired' ? (
              <View style={{ position: 'absolute', right: -12, top: -10 }}>
                <Seal size={48} />
              </View>
            ) : null}
            <T size={14} lh={18} w="900" center numberOfLines={2} style={{ marginTop: 13, marginHorizontal: -4 }}>
              {paper.subject || paper.title}
            </T>
            <T size={14} lh={18} w="700" center color={state.kind === 'failed' ? p.roseInk : p.sub}>
              {line}
            </T>
          </View>
        )}
      </Pressable>
      {tidy ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('shelf.throwOut', { title: paper.title })}
          onPress={() => {
            haptic.warning();
            onDelete();
          }}
          style={{ position: 'absolute', left: -12, top: -14, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#c2183f', alignItems: 'center', justifyContent: 'center' }}>
            <Ms name="remove" size={20} color="#ffffff" />
          </View>
        </Pressable>
      ) : null}
    </Wobble>
  );
}

/** Two seconds of wobbling when "Tidy up" is pressed, then still. */
function Wobble({ on, index, style, children }: { on: boolean; index: number; style: { width: number }; children: React.ReactNode }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    const quick = { duration: 80 + (index % 3) * 8, easing: Easing.inOut(Easing.ease) };
    if (on) v.value = withSequence(withRepeat(withSequence(withTiming(1.6, quick), withTiming(-1.6, quick)), 11, false), withTiming(0, quick));
    else {
      cancelAnimation(v);
      v.value = withTiming(0, { duration: 80 });
    }
  }, [calm, index, on, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value}deg` }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
