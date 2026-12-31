import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { QuietLine, QuietLink, SoftFoot, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Col, K, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { Moves } from '@/components/onboarding/introMotion';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import type { LibraryPaper } from '@/library/api';
import type { LocalPaper } from '@/library/db';
import type { RowState } from '@/library/state';
import { clock, timeLeft, type PaperWork } from '@/library/work';

import { BookCover, coverFor, Plank, SavingCover, wood } from './Booklet';

/** The parts of the paper reader: the row of pages, the clock of a sitting, and what is shown when a paper cannot open. */

/* ------------------------------------------------------------------------------------------------ pages */

const PAGE_W = 38;

/** Every page as a small button, the one being read raised. */
export function PageRow({ page, pages, onGo }: { page: number; pages: number; onGo: (n: number) => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const row = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const step = PAGE_W + 6;
  const fits = width > 0 && pages * step - 6 <= width - 32;
  useEffect(() => {
    if (width && !fits) row.current?.scrollTo({ x: Math.max(0, 16 + (page - 0.5) * step - width / 2), animated: true });
  }, [fits, page, step, width]);
  return (
    <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, flexGrow: 1 }}>
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => {
        const on = n === page;
        return (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={t('read.pageN', { n })}
            accessibilityState={{ selected: on }}
            onPress={() => {
              haptic.select();
              onGo(n);
            }}
            style={fits ? { flex: 1, maxWidth: 60 } : { width: PAGE_W }}
          >
            <View style={{ height: 52, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? K.violet : p.card, boxShadow: `0 3px 0 0 ${on ? K.violetEdge : s.lip}`, transform: [{ translateY: on ? -6 : 0 }] }}>
              <T size={15} lh={20} w="900" color={on ? '#ffffff' : p.sub} maxFontSizeMultiplier={1.1}>
                {n}
              </T>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** One of the reader's three tools. */
export function Tool({ pic, label, sub, onPress }: { pic: React.ReactNode; label: string; sub: string; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${sub}`}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={{ flex: 1, minWidth: 0, marginBottom: 3 }}
    >
      {({ pressed }) => (
        <View style={[{ minHeight: 64, borderRadius: 16, paddingHorizontal: 4, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${soft().lip}` }]}>
          <Row gap={5}>
            {pic}
            <T size={15} lh={22} w="900" numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ flexShrink: 1 }}>
              {label}
            </T>
          </Row>
          <T size={14} lh={18} w="700" center color={p.sub} numberOfLines={1} maxFontSizeMultiplier={1.15}>
            {sub}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/** "You stopped here", for two seconds when a paper opens again in the middle. */
export function StoppedHere() {
  const t = useT();
  return (
    <Moves frames={{ y: [-10, 0, 0, -6], opacity: [0, 1, 1, 0] }} at={[0, 0.12, 0.85, 1]} duration={3000} delay={500} pointerEvents="none">
      <View style={{ height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: '#191930', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ms name="bookmark" size={20} color={K.gold} fill />
        <T size={15} lh={20} w="900" color="#ffffff">
          {t('read.stopped')}
        </T>
      </View>
    </Moves>
  );
}

/* ------------------------------------------------------------------------------------------------ the clock */

/** The top of the reader while a paper is sat like an exam: stop, the time left and Finish. It counts from the clock on the
 *  wall, so it is still right after the phone was locked. */
export function SittingBar({ sitting, onStop, onFinish }: { sitting: NonNullable<PaperWork['sitting']>; onStop: () => void; onFinish: () => void }) {
  const t = useT();
  const s = soft();
  const calm = useReducedMotion();
  const [now, setNow] = useState(() => Date.now());
  const left = timeLeft(sitting, now);
  const over = left <= 0;
  useEffect(() => {
    if (over) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [over, sitting]);
  const wasOver = useRef(over);
  useEffect(() => {
    if (over && !wasOver.current) {
      haptic.warning();
      playEvent('timer.stop');
    }
    wasOver.current = over;
  }, [over]);
  const share = sitting.limit > 0 ? left / sitting.limit : 0;
  const v = useSharedValue(share);
  useEffect(() => {
    v.value = calm ? share : withTiming(share, { duration: 900 });
  }, [calm, share, v]);
  const sand = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return (
    <View>
      <Row gap={10} style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 9 }}>
        <RoundBtn icon="close" label={t('sit.stop')} onPress={onStop} />
        <View accessible accessibilityRole="timer" accessibilityLabel={over ? t('sit.over') : t('sit.left', { time: clock(left) })} style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: over ? '#a3123a' : '#191930', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <ArtIcon name="ui-clock" size={26} />
          <T size={over ? 17 : 22} lh={28} w="900" color="#ffffff" maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
            {over ? t('sit.over') : clock(left)}
          </T>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sit.finish')}
          onPress={() => {
            haptic.tap();
            onFinish();
          }}
        >
          {({ pressed }) => (
            <View style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: K.gold, opacity: pressed ? 0.8 : 1 }}>
              <T size={16} lh={21} w="900" color="#3f2f00" maxFontSizeMultiplier={1.15}>
                {t('sit.finish')}
              </T>
            </View>
          )}
        </Pressable>
      </Row>
      <View style={{ height: 5, backgroundColor: s.track }}>
        <Animated.View style={[{ height: 5, backgroundColor: over ? '#a3123a' : K.violet }, sand]} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------------------------------------ a paper that cannot open */

/** A file that did not finish saving, or that the phone cannot read. Getting it again keeps the page and the ticks. */
export function DamagedPaper({ paper, state, fixed, onBack, onAgain, onOpen, onDelete }: { paper: LibraryPaper; state: RowState; fixed: boolean; onBack: () => void; onAgain: () => void; onOpen: () => void; onDelete: () => void }) {
  const t = useT();
  const p = kp();
  const w = wood();
  const insets = useSafeAreaInsets();
  const busy = state.kind === 'downloading' || state.kind === 'waiting';
  const failed = state.kind === 'failed' && !fixed;
  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      topColor={w.back}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 2 }}>
          <Btn tone={busy ? 'lilac' : 'gold'} disabled={busy} label={fixed ? t('shelf.openPaper') : busy ? (state.kind === 'downloading' ? t('shelf.savingPct', { n: state.pct }) : t('library.status.waiting')) : t('broken.again')} onPress={fixed ? onOpen : onAgain} />
          {fixed || busy ? null : <QuietLink label={t('broken.delete')} onPress={onDelete} />}
        </SoftFoot>
      }
    >
      <View style={{ marginTop: -insets.top, paddingTop: insets.top, backgroundColor: w.back }}>
        <TitleRow title={t('book.title')} onBack={onBack} label={t('qr.back')} />
        <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ height: 268, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 12 }}>
          <View style={{ marginBottom: 6 }}>{state.kind === 'downloading' ? <SavingCover paper={paper} pct={state.pct} width={170} height={215} /> : <BookCover {...coverFor(paper)} width={170} height={215} faint={!fixed} />}</View>
          <Image source={fixed ? images.done : images.paperProblem} contentFit="contain" style={{ width: 118, height: 156 }} accessibilityIgnoresInvertColors />
        </View>
      </View>
      <Plank square />
      <Col gap={10} style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 30 }} accessibilityLiveRegion="polite">
        <T size={23} lh={29} w="900" center accessibilityRole="header">
          {t(fixed ? 'broken.fixed' : 'broken.title')}
        </T>
        <T size={16} lh={24} w="700" center color={p.sub}>
          {t(fixed ? 'broken.fixedBody' : 'broken.body')}
        </T>
        {failed ? (
          <T size={14} lh={20} w="800" center color={p.roseInk}>
            {state.message}
          </T>
        ) : null}
      </Col>
    </Screen>
  );
}

/** Premium has ended: the copies stay on the phone, closed. */
export function EndedPaper({ closed, open, onBack, onPremium, onFree }: { /** The Premium papers on this phone. */ closed: LocalPaper[]; /** How many free ones still open. */ open: number; onBack: () => void; onPremium: () => void; onFree: () => void }) {
  const t = useT();
  const p = kp();
  const n = closed.length;
  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 2 }}>
          <Btn tone="gold" label={t('papers.seePremium')} onPress={onPremium} />
          {open ? <QuietLink label={t('ended.free')} onPress={onFree} /> : null}
        </SoftFoot>
      }
    >
      <TitleRow title={t('shelf.title')} onBack={onBack} label={t('qr.back')} />
      <Col gap={20} style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: 'row', justifyContent: 'center', gap: 24 }}>
          {closed.slice(0, 3).map((l) => (
            <View key={l.paper.id}>
              <BookCover {...coverFor(l.paper)} width={92} height={116} />
              <View style={{ position: 'absolute', left: -3, right: -8, top: 47, height: 22, borderRadius: 3, backgroundColor: K.gold, alignItems: 'center', justifyContent: 'center' }}>
                <Ms name="lock" size={16} color="#4a3700" fill />
              </View>
            </View>
          ))}
        </View>
        <Col gap={10} style={{ alignItems: 'center' }}>
          <Image source={images.locked} contentFit="contain" style={{ width: 104, height: 132 }} accessible={false} accessibilityIgnoresInvertColors />
          <T size={23} lh={29} w="900" center accessibilityRole="header">
            {t('ended.title')}
          </T>
          <T size={16} lh={24} w="700" center color={p.sub}>
            {[n === 1 ? t('ended.bodyOne') : t('ended.body', { n }), open === 1 ? t('ended.stillOne') : open ? t('ended.still', { n: open }) : null].filter(Boolean).join(' ')}
          </T>
        </Col>
        <QuietLine art="ui-done">{t('ended.safe')}</QuietLine>
      </Col>
    </Screen>
  );
}
