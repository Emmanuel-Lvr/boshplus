import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { MascotImage } from '@/components/ollie/MascotImage';
import { Btn, Col, Field, Ico, IconBtn, K, KCard, KPill, Ms, Note, Row, T, kp } from '@/components/kit';
import { HndError, hndApi, type PdfLink, type PdfRequest } from '@/hnd/api';
import { MAX_CHOSEN, useHndSelection } from '@/hnd/selection';
import { useSheetSound } from '@/hooks/use-sound';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { ArtIcon } from '@/components/ui/ArtIcon';

/**
 * The PDF sheet (Stitch "PDF Compilation Builder" and "PDF Generation States"): build a revision PDF from the ticked
 * questions, or make the original paper, then show making / ready / Premium-needed.
 * Left out of the Stitch design on purpose: prices and payment badges (payments do not exist), fake progress
 * percentages, file sizes we do not know, and any "certified" or "official" claim.
 */

type Phase = { kind: 'form' } | { kind: 'making' } | { kind: 'ready'; link: PdfLink } | { kind: 'premium'; message: string } | { kind: 'error'; message: string };

export type SheetMode = { kind: 'builder' } | { kind: 'original'; examId: string; title: string };

const minutesLeft = (iso: string) => {
  const ms = Date.parse(iso) - Date.now();
  return Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / 60000)) : 15;
};

function RadioCard({ title, body, on, onPress }: { title: string; body: string; on: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <KCard tight sel={on} onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }}>
      <Row gap={12} top>
        <Ms name={on ? 'radio_button_checked' : 'radio_button_unchecked'} size={24} color={on ? K.blue : p.mute} />
        <Col f1 gap={2}>
          <T w="800" color={on ? p.primary : p.text}>
            {title}
          </T>
          <T k="sm" color={p.sub}>
            {body}
          </T>
        </Col>
      </Row>
    </KCard>
  );
}

export function PdfSheet({ mode, onClose }: { mode: SheetMode | null; onClose: () => void }) {
  useSheetSound(mode !== null);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const t = useT();
  const chosen = useHndSelection((s) => s.chosen);
  const remove = useHndSelection((s) => s.remove);
  const moveUp = useHndSelection((s) => s.moveUp);
  const [title, setTitle] = useState('');
  const [style, setStyle] = useState<'compilation' | 'selection'>('compilation');
  // The parent gives the sheet a new key each time it opens, so this starts fresh. An original paper has nothing to
  // choose: it starts making at once.
  const [phase, setPhase] = useState<Phase>(() => (mode?.kind === 'original' ? { kind: 'making' } : { kind: 'form' }));

  const close = () => {
    if (phase.kind !== 'making') onClose();
  };

  const make = async () => {
    if (!mode) return;
    setPhase({ kind: 'making' });
    const request: PdfRequest =
      mode.kind === 'original'
        ? { kind: 'original', examId: mode.examId }
        : { kind: style, questionIds: chosen.map((c) => c.id), ...(title.trim() ? { title: title.trim() } : {}) };
    try {
      const link = await hndApi.pdf(request);
      haptic.success();
      setPhase({ kind: 'ready', link });
    } catch (e) {
      if (e instanceof HndError && e.code === 'premium_required') setPhase({ kind: 'premium', message: e.message });
      else setPhase({ kind: 'error', message: e instanceof Error ? e.message : t('pdf.failed') });
    }
  };

  const started = useRef(false);
  useEffect(() => {
    if (mode?.kind === 'original' && !started.current) {
      started.current = true;
      void Promise.resolve().then(make);
    }
    // Runs once per opening (the sheet is remounted for each one).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const visible = mode !== null;

  const heading = mode?.kind === 'original' ? mode.title : t('pdf.heading');

  const p = kp();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: p.scrim }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('pdf.close')} onPress={close} style={{ flex: 1 }} />
        <View style={{ maxHeight: '88%', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.card, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: p.field, marginBottom: 12 }} />
          <Row gap={10} style={{ paddingHorizontal: 20 }}>
            <ArtIcon name="explore-library" size={36} />
            <T k="h3" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
              {heading}
            </T>
            {phase.kind !== 'making' ? <IconBtn solid icon="close" label={t('pdf.close')} onPress={close} /> : null}
          </Row>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4, gap: 14 }} keyboardShouldPersistTaps="handled">
            {phase.kind === 'form' && mode?.kind === 'builder' ? (
              <>
                <T color={p.sub}>{t('pdf.intro')}</T>
                <Col gap={6}>
                  <T k="lbl">
                    {t('pdf.titleLabel')}{' '}
                    <T k="sm" color={p.sub}>
                      {t('pdf.optional')}
                    </T>
                  </T>
                  <Field value={title} onChangeText={setTitle} maxLength={80} placeholder={t('pdf.titlePlaceholder')} accessibilityLabel={t('pdf.titleLabel')} />
                </Col>
                <T k="lbl">{t('pdf.arrange')}</T>
                <RadioCard title={t('pdf.compilation')} body={t('pdf.compilationBody')} on={style === 'compilation'} onPress={() => setStyle('compilation')} />
                <RadioCard title={t('pdf.selection')} body={t('pdf.selectionBody')} on={style === 'selection'} onPress={() => setStyle('selection')} />
                <KCard flat tight bg={p.goldBg} borderColor={K.gold}>
                  <Row gap={8} top>
                    <Ms name="info" fill size={20} color={p.goldInk} />
                    <T k="sm" color={p.goldInk} style={{ flex: 1, minWidth: 0 }}>
                      <T k="sm" w="800" color={p.goldInk}>
                        {t('pdf.notOfficial')}{' '}
                      </T>
                      {t('pdf.notOfficialBody')}
                    </T>
                  </Row>
                </KCard>
                <Row between>
                  <T k="lbl">{t('pdf.chosen', { n: chosen.length })}</T>
                  <T k="tag" color={p.sub}>
                    {t('pdf.max', { n: MAX_CHOSEN })}
                  </T>
                </Row>
                <View style={{ gap: 8 }}>
                  {chosen.map((c, i) => (
                    <KCard key={c.id} tight>
                      <Row gap={8}>
                        <IconBtn icon="arrow_upward" label={t('pdf.moveUp', { n: c.number })} disabled={i === 0} onPress={() => moveUp(c.id)} />
                        <Col f1 gap={4} style={{ minWidth: 0 }}>
                          <T w="800" numberOfLines={1}>
                            Q{c.number} · {c.preview}
                          </T>
                          <KPill tone="grey" label={c.source} style={{ alignSelf: 'flex-start' }} />
                        </Col>
                        <IconBtn solid icon="close" label={t('pdf.remove', { n: c.number })} onPress={() => remove(c.id)} />
                      </Row>
                    </KCard>
                  ))}
                </View>
                <Btn label={t('pdf.make')} icon="bolt" disabled={!chosen.length} onPress={make} />
                <Btn tone="ghost" label={t('pdf.keepChoosing')} onPress={close} />
              </>
            ) : null}

            {phase.kind === 'making' ? (
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
                <View style={{ width: 112, height: 112, borderRadius: 999, borderWidth: 6, borderColor: K.blue, alignItems: 'center', justifyContent: 'center' }}>
                  <MascotImage source={images.thinking} contentFit="contain" style={{ width: 80, height: 80 }} />
                </View>
                <T k="h3">{t('pdf.making')}</T>
                <T center color={p.sub}>
                  {t('pdf.seconds')}
                </T>
                <ActivityIndicator color={p.primary} />
              </View>
            ) : null}

            {phase.kind === 'ready' ? (
              <View style={{ gap: 12 }}>
                <Row gap={12}>
                  <Ico round fill="mint" icon="check" />
                  <T k="h3">{t('pdf.ready')}</T>
                </Row>
                <KCard tight>
                  <Row gap={12}>
                    <ArtIcon name="premium-download" size={48} />
                    <Col f1 style={{ minWidth: 0 }}>
                      <T w="800" numberOfLines={1}>
                        {phase.link.filename}
                      </T>
                      {phase.link.pages ? (
                        <T k="sm" color={p.sub}>
                          {phase.link.pages === 1 ? t('library.pageOne') : t('library.pages', { n: phase.link.pages })}
                        </T>
                      ) : null}
                    </Col>
                  </Row>
                </KCard>
                <Btn tone="mint" label={t('papers.openPdf')} trailingIcon="description" onPress={() => WebBrowser.openBrowserAsync(phase.link.url)} />
                <Btn tone="soft" label={t('pdf.share')} trailingIcon="ios_share" onPress={() => Share.share({ message: phase.link.url, url: phase.link.url })} />
                <Row gap={6} top>
                  <Ms name="schedule" size={16} color={p.sub} />
                  <T k="sm" color={p.sub} style={{ flex: 1, minWidth: 0 }}>
                    {t('pdf.expires', { n: minutesLeft(phase.link.expiresAt) })}
                  </T>
                </Row>
              </View>
            ) : null}

            {phase.kind === 'premium' ? (
              <View style={{ gap: 12 }}>
                <KCard bg={p.goldBg} borderColor={K.gold} lipColor={K.gold}>
                  <Row gap={12}>
                    <MascotImage source={images.premium} contentFit="contain" style={{ width: 56, height: 56 }} />
                    <Col f1 style={{ minWidth: 0 }}>
                      <T k="tag" color={p.goldInk}>
                        {t('premium.name')}
                      </T>
                      <T w="800">{phase.message}</T>
                    </Col>
                  </Row>
                </KCard>
                <Note icon="check_circle" iconColor={K.mint}>
                  <T k="sm" color={p.sub}>
                    <T k="sm" w="800">
                      {t('pdf.free')}{' '}
                    </T>
                    {t('pdf.freeBody')}
                  </T>
                </Note>
                <Note icon="star" iconColor={K.gold}>
                  <T k="sm" color={p.sub}>
                    <T k="sm" w="800">
                      {t('pdf.withPremium')}{' '}
                    </T>
                    {t('pdf.withPremiumBody')}
                  </T>
                </Note>
                <Btn
                  tone="gold"
                  label={t('papers.seePremium')}
                  trailingIcon="rocket_launch"
                  onPress={() => {
                    close();
                    router.push('/premium');
                  }}
                />
                <Btn tone="ghost" label={t('tutor.notNow')} onPress={close} />
              </View>
            ) : null}

            {phase.kind === 'error' ? (
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 16 }}>
                <MascotImage source={images.offline} contentFit="contain" style={{ width: 100, height: 100 }} />
                <T w="800" center>
                  {phase.message}
                </T>
                <Btn sm tone="soft" label={t('library.tryAgain')} onPress={make} />
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
