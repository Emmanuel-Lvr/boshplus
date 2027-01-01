import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { Choices, QuietLine, QuietLink, SoftFoot, SoftState, softField, softPage } from '@/components/exam-centre/ExamParts';
import { Btn, Col, Field, IconBtn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { BookCover } from '@/components/library/Booklet';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { HndError, hndApi, type PdfLink } from '@/hnd/api';
import { MAX_CHOSEN, useHndSelection } from '@/hnd/selection';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { OWN_COVER } from '@/library/shelf';

/**
 * The student's own paper, from the typed questions they chose: a name, an order, and a printer that pushes the booklet out
 * once the PDF is really made. It says that it is not an official paper, and holds no answers.
 */

type Phase = { kind: 'form' } | { kind: 'making' } | { kind: 'ready'; link: PdfLink } | { kind: 'premium' } | { kind: 'error'; message: string };

const minutesLeft = (iso: string) => {
  const ms = Date.parse(iso) - Date.now();
  return Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / 60000)) : 15;
};

export default function MyPaperScreen() {
  const t = useT();
  const p = kp();
  const s = soft();
  const router = useRouter();
  const chosen = useHndSelection((x) => x.chosen);
  const remove = useHndSelection((x) => x.remove);
  const moveUp = useHndSelection((x) => x.moveUp);
  const [title, setTitle] = useState('');
  const [order, setOrder] = useState<'compilation' | 'selection'>('compilation');
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/hnd-papers'));
  const making = phase.kind === 'making';
  const ready = phase.kind === 'ready';

  const make = async () => {
    setPhase({ kind: 'making' });
    try {
      const link = await hndApi.pdf({ kind: order, questionIds: chosen.map((c) => c.id), ...(title.trim() ? { title: title.trim() } : {}) });
      if (!live.current) return;
      setPhase({ kind: 'ready', link });
      haptic.success();
      playEvent('action.saved');
    } catch (e) {
      if (!live.current) return;
      if (e instanceof HndError && e.code === 'premium_required') setPhase({ kind: 'premium' });
      else setPhase({ kind: 'error', message: e instanceof HndError && e.code === 'offline' ? e.message : t('pdf.failed') });
    }
  };
  /** Any change after printing needs a new print. */
  const change = (fn: () => void) => {
    fn();
    setPhase((x) => (x.kind === 'making' ? x : { kind: 'form' }));
  };

  if (!chosen.length)
    return (
      <Screen tabBar={false} background={s.page} bottomPad={24}>
        <TitleRow title={t('mine.title')} onBack={back} label={t('qr.back')} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={images.thinking} title={t('mine.none')}>
            <Btn tone="violet" label={t('mine.choose')} onPress={() => router.navigate('/hnd-papers')} />
          </SoftState>
        </View>
      </Screen>
    );

  const count = chosen.length === 1 ? t('mine.countOne') : t('hnd.questionCount', { n: chosen.length });
  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 2 }}>
          {phase.kind === 'ready' ? (
            <>
              <Btn tone="violet" label={t('mine.open')} onPress={() => void WebBrowser.openBrowserAsync(phase.link.url).catch(() => undefined)} />
              <QuietLink label={t('pdf.share')} color={s.ink} onPress={() => void Share.share({ message: phase.link.url, url: phase.link.url }).catch(() => undefined)} />
            </>
          ) : phase.kind === 'premium' ? (
            <Btn tone="gold" label={t('papers.seePremium')} onPress={() => router.push('/premium')} />
          ) : (
            <Btn tone="gold" label={t(making ? 'mine.printing' : phase.kind === 'error' ? 'library.tryAgain' : 'mine.print')} disabled={making} onPress={make} />
          )}
        </SoftFoot>
      }
    >
      <TitleRow title={t('mine.title')} onBack={back} label={t('qr.back')} />
      <Printer out={ready} busy={making} title={title.trim() || t('mine.title')} foot={count} />
      <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 16, paddingTop: 22, gap: 18 }}>
        {ready ? <QuietLine art="ui-clock">{t('pdf.expires', { n: minutesLeft(phase.link.expiresAt) })}</QuietLine> : null}
        {phase.kind === 'premium' ? <QuietLine art="ui-crown">{t('mine.premium')}</QuietLine> : null}
        {phase.kind === 'error' ? (
          <T lh={21} w="800" color={p.roseInk}>
            {phase.message}
          </T>
        ) : null}
        <Col gap={8}>
          <T size={16} lh={21} w="900">
            {t('mine.name')}
          </T>
          <Field value={title} onChangeText={(v) => change(() => setTitle(v))} editable={!making} maxLength={80} placeholder={t('mine.example')} accessibilityLabel={t('mine.name')} style={softField()} />
        </Col>
        <Col gap={8}>
          <T size={16} lh={21} w="900">
            {t('mine.order')}
          </T>
          <Choices
            label={t('mine.order')}
            size={16}
            items={[
              { key: 'compilation', label: t('mine.byPaper') },
              { key: 'selection', label: t('mine.myOrder') },
            ]}
            value={order}
            onChange={(v) => (making ? undefined : change(() => setOrder(v)))}
          />
          <T size={14} lh={20} w="700" color={p.sub}>
            {t(order === 'compilation' ? 'mine.byPaperBody' : 'mine.myOrderBody')}
          </T>
        </Col>
        <SoftCard style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
          {chosen.map((c, i) => (
            <Row key={c.id} gap={6} style={{ minHeight: 60, paddingVertical: 6, borderTopWidth: i ? 1.5 : 0, borderTopColor: s.line }}>
              {order === 'selection' ? <IconBtn icon="arrow_upward" label={t('pdf.moveUp', { n: c.number })} disabled={i === 0 || making} onPress={() => change(() => moveUp(c.id))} /> : null}
              <Col f1>
                <T lh={20} w="800" numberOfLines={1}>
                  {c.preview}
                </T>
                <T size={14} lh={19} w="700" color={p.sub} numberOfLines={1}>
                  {`${c.source}, ${t('read.questionN', { n: c.number })}`}
                </T>
              </Col>
              <IconBtn icon="close" label={t('pdf.remove', { n: c.number })} disabled={making} onPress={() => change(() => remove(c.id))} />
            </Row>
          ))}
        </SoftCard>
        <T size={14} lh={20} w="700" color={p.sub}>
          {`${count}. ${t('mine.honest')}`}
          {chosen.length > MAX_CHOSEN - 10 ? ` ${t('hnd.max', { n: MAX_CHOSEN })}` : ''}
        </T>
      </View>
    </Screen>
  );
}

/** A violet printer: its light blinks while the PDF is made, then the booklet comes up out of the slot in short pushes. */
function Printer({ out, busy, title, foot }: { out: boolean; busy: boolean; title: string; foot: string }) {
  const calm = useReducedMotion();
  const v = useSharedValue(out ? 1 : 0);
  const led = useSharedValue(1);
  useEffect(() => {
    v.value = calm ? (out ? 1 : 0) : withTiming(out ? 1 : 0, { duration: out ? 1500 : 300, easing: Easing.linear });
  }, [calm, out, v]);
  useEffect(() => {
    if (busy && !calm) led.value = withRepeat(withSequence(withTiming(0.2, { duration: 150 }), withTiming(1, { duration: 150 })), -1);
    else {
      cancelAnimation(led);
      led.value = 1;
    }
    return () => cancelAnimation(led);
  }, [busy, calm, led]);
  // Nine pushes, like a printer feeding paper.
  const book = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - Math.floor(v.value * 9) / 9) * 206 }] }));
  const light = useAnimatedStyle(() => ({ opacity: led.value }));
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ alignSelf: 'center', width: 310, height: 276 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 254, overflow: 'hidden' }}>
        <Animated.View style={[{ position: 'absolute', left: 68, top: 26 }, book]}>
          <BookCover colour={OWN_COVER} exam="BoshPlus" title={title} foot={foot} width={172} height={217} picture={<ArtIcon name="exam-ai-write" size={56} />} />
        </Animated.View>
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 242, height: 26, borderRadius: 13, backgroundColor: '#5a2fd6', boxShadow: '0 5px 0 0 #43219f' }}>
        <View style={{ position: 'absolute', left: 24, right: 24, top: 9, height: 7, borderRadius: 4, backgroundColor: '#24125c' }} />
        <Animated.View style={[{ position: 'absolute', right: 9, top: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: out ? '#35c06f' : '#FFC93C' }, light]} />
      </View>
    </View>
  );
}
