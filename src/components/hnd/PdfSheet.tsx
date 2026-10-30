import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { HndError, hndApi, type PdfLink, type PdfRequest } from '@/hnd/api';
import { MAX_CHOSEN, useHndSelection } from '@/hnd/selection';
import { haptic } from '@/lib/haptics';
import { colors, FONT_SCALE_CAP } from '@/theme';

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
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      className={`flex-row gap-3 rounded-2xl p-space-md ${on ? 'bg-surface-container-low' : 'bg-surface-container-lowest'}`}
      style={{ boxShadow: `0 3px 0 0 ${on ? '#bbc3ff' : '#e2dfff'}` }}
    >
      <View className={`mt-0.5 h-6 w-6 items-center justify-center rounded-full ${on ? 'bg-primary' : 'bg-surface-container-high'}`}>
        {on ? <View className="h-2.5 w-2.5 rounded-full bg-white" /> : null}
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="body-lg" weight="700" className={on ? 'text-primary' : 'text-on-surface'}>
          {title}
        </Text>
        <Text variant="body-md" className="mt-0.5 text-on-surface-variant">
          {body}
        </Text>
      </View>
    </Pressable>
  );
}

export function PdfSheet({ mode, onClose }: { mode: SheetMode | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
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
      else setPhase({ kind: 'error', message: e instanceof Error ? e.message : 'The PDF could not be made. Please try again.' });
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

  const heading = mode?.kind === 'original' ? mode.title : 'Your revision PDF';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(20,20,43,0.5)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={{ flex: 1 }} />
        <View className="max-h-[88%] rounded-t-[28px] bg-surface-container-lowest pt-3" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8, boxShadow: '0 -12px 32px rgba(20,20,43,0.12)' }}>
          <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-surface-container-highest" />
          <View className="flex-row items-center gap-2 px-margin">
            <View className="h-8 w-8 items-center justify-center rounded-lg bg-surface-container">
              <Icon name="menu_book" size={20} color={colors.tertiary} />
            </View>
            <Text variant="headline-sm" className="min-w-0 flex-1" numberOfLines={1}>
              {heading}
            </Text>
            {phase.kind !== 'making' ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} className="h-10 w-10 items-center justify-center rounded-full bg-surface-container">
                <Icon name="close" size={22} color={colors['on-surface']} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, gap: 14 }} keyboardShouldPersistTaps="handled">
            {phase.kind === 'form' && mode?.kind === 'builder' ? (
              <>
                <Text variant="body-md" className="text-on-surface-variant">
                  Put the questions you chose into one printable PDF.
                </Text>
                <View className="gap-1.5">
                  <Text variant="label-md" weight="700">
                    Title <Text variant="label-sm" className="text-on-surface-variant">(optional)</Text>
                  </Text>
                  <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
                    value={title}
                    onChangeText={setTitle}
                    maxLength={80}
                    placeholder="e.g. Digital Electronics mock"
                    placeholderTextColor={colors.outline}
                    className="rounded-2xl bg-surface-container-low px-4 py-3.5 text-on-surface"
                    style={{ fontSize: 16 }}
                  />
                </View>
                <Text variant="label-md" weight="700">
                  How to arrange them
                </Text>
                <RadioCard
                  title="Revision compilation"
                  body="Grouped by paper. Every question shows where it comes from (e.g. HND 2024 · Digital Electronics · Question 14)."
                  on={style === 'compilation'}
                  onPress={() => setStyle('compilation')}
                />
                <RadioCard title="Selected questions" body="In the order below, each with where it comes from." on={style === 'selection'} onPress={() => setStyle('selection')} />
                <View className="flex-row items-start gap-2 rounded-2xl p-space-md" style={{ backgroundColor: '#fff4dc', borderWidth: 1, borderColor: '#f3c76b' }}>
                  <Icon name="info" size={20} color={colors['on-secondary-container']} />
                  <Text variant="body-md" className="min-w-0 flex-1" style={{ color: '#6f5400' }}>
                    <Text variant="body-md" weight="800" style={{ color: '#6f5400' }}>
                      Not an official exam paper:{' '}
                    </Text>
                    questions chosen from past HND papers for revision. No answers or marking schemes are included.
                  </Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text variant="label-md" weight="700">
                    Chosen questions ({chosen.length})
                  </Text>
                  <Text variant="label-sm" className="text-on-surface-variant">
                    Max {MAX_CHOSEN}
                  </Text>
                </View>
                <View className="gap-2">
                  {chosen.map((c, i) => (
                    <View key={c.id} className="flex-row items-center gap-2 rounded-xl bg-surface-container-lowest p-2.5" style={{ boxShadow: '0 2px 0 0 #e2dfff' }}>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Move question ${c.number} up`} disabled={i === 0} onPress={() => moveUp(c.id)} hitSlop={6} className="h-9 w-9 items-center justify-center" style={{ opacity: i === 0 ? 0.3 : 1 }}>
                        <Icon name="arrow_upward" size={20} color={colors['on-surface-variant']} />
                      </Pressable>
                      <View className="min-w-0 flex-1">
                        <Text variant="body-md" weight="700" numberOfLines={1}>
                          Q{c.number} · {c.preview}
                        </Text>
                        <View className="mt-1 self-start rounded-full bg-surface-container px-2 py-0.5">
                          <Text variant="label-sm" className="text-on-surface-variant">
                            {c.source}
                          </Text>
                        </View>
                      </View>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Remove question ${c.number}`} onPress={() => remove(c.id)} className="h-10 w-10 items-center justify-center rounded-xl bg-surface-container-low">
                        <Icon name="close" size={20} color={colors['on-surface']} />
                      </Pressable>
                    </View>
                  ))}
                </View>
                <TactileButton label="Make my PDF" leadingIcon="bolt" disabled={!chosen.length} onPress={make} />
                <Pressable accessibilityRole="button" onPress={close} className="items-center py-2">
                  <Text variant="label-lg" weight="700" className="text-primary">
                    Keep choosing questions
                  </Text>
                </Pressable>
              </>
            ) : null}

            {phase.kind === 'making' ? (
              <View className="items-center gap-space-sm py-space-lg">
                <View className="h-28 w-28 items-center justify-center rounded-full border-[6px] border-primary">
                  <Image source={images.thinking} contentFit="contain" style={{ width: 80, height: 80 }} />
                </View>
                <Text variant="headline-sm">Making your PDF…</Text>
                <Text variant="body-md" className="text-center text-on-surface-variant">
                  This takes a few seconds.
                </Text>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : null}

            {phase.kind === 'ready' ? (
              <View className="gap-space-sm">
                <View className="flex-row items-center gap-3">
                  <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: '#dcf5e6' }}>
                    <Icon name="check_circle" size={24} color="#0b8a52" />
                  </View>
                  <Text variant="headline-sm">Your PDF is ready ✓</Text>
                </View>
                <View className="flex-row items-center gap-3 rounded-2xl bg-surface-container-low p-space-md">
                  <View className="h-12 w-12 items-center justify-center rounded-xl bg-white">
                    <Icon name="picture_as_pdf" size={30} color="#c62828" />
                  </View>
                  <View className="min-w-0 flex-1">
                    <Text variant="body-md" weight="700" numberOfLines={1}>
                      {phase.link.filename}
                    </Text>
                    {phase.link.pages ? (
                      <Text variant="body-sm" className="text-on-surface-variant">
                        {phase.link.pages} page{phase.link.pages === 1 ? '' : 's'}
                      </Text>
                    ) : null}
                  </View>
                </View>
                <TactileButton label="Open PDF" trailingIcon="description" bgColor="#0b8a52" edgeColor="#06603a" onPress={() => WebBrowser.openBrowserAsync(phase.link.url)} />
                <TactileButton label="Share link" trailingIcon="ios_share" tone="soft" onPress={() => Share.share({ message: phase.link.url, url: phase.link.url })} />
                <View className="flex-row items-start gap-1.5">
                  <Icon name="schedule" size={16} color={colors['on-surface-variant']} />
                  <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
                    The link works for {minutesLeft(phase.link.expiresAt)} minutes. Make it again any time.
                  </Text>
                </View>
              </View>
            ) : null}

            {phase.kind === 'premium' ? (
              <View className="gap-space-sm">
                <View className="flex-row items-center gap-3 rounded-2xl p-space-md" style={{ backgroundColor: '#fff4dc' }}>
                  <Image source={images.premium} contentFit="contain" style={{ width: 56, height: 56 }} />
                  <View className="min-w-0 flex-1">
                    <Text variant="label-sm" weight="800" className="uppercase tracking-wide" style={{ color: '#6f5400' }}>
                      BoshPlus Premium
                    </Text>
                    <Text variant="body-lg" weight="700">
                      {phase.message}
                    </Text>
                  </View>
                </View>
                <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container-low p-space-md">
                  <Icon name="check_circle" size={20} color="#0b8a52" />
                  <Text variant="body-md" className="min-w-0 flex-1">
                    <Text variant="body-md" weight="700">
                      Always free:{' '}
                    </Text>
                    reading every question of every paper here in the app.
                  </Text>
                </View>
                <View className="flex-row items-start gap-2 rounded-2xl p-space-md" style={{ backgroundColor: '#fff8e8' }}>
                  <Icon name="star" size={20} color={colors['on-secondary-container']} />
                  <Text variant="body-md" className="min-w-0 flex-1">
                    <Text variant="body-md" weight="700">
                      With Premium:{' '}
                    </Text>
                    download whole papers and your own revision PDFs, ready to print.
                  </Text>
                </View>
                <TactileButton
                  label="See Premium"
                  tone="reward"
                  trailingIcon="rocket_launch"
                  onPress={() => {
                    close();
                    router.push('/premium');
                  }}
                />
                <Pressable accessibilityRole="button" onPress={close} className="items-center py-2">
                  <Text variant="label-lg" weight="700" className="text-on-surface-variant">
                    Not now
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {phase.kind === 'error' ? (
              <View className="items-center gap-space-sm py-space-md">
                <Image source={images.offline} contentFit="contain" style={{ width: 100, height: 100 }} />
                <Text variant="body-lg" weight="700" className="text-center">
                  {phase.message}
                </Text>
                <TactileButton label="Try again" tone="outline" size="sm" onPress={make} />
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
