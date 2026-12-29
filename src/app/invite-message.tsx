import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, Share, View, type HostInstance } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { pathInfo } from '@/academic';
import { Choices, SoftFoot, softField, softPage } from '@/components/exam-centre/ExamParts';
import { CARD, InviteCard, LOOKS, type CardLook } from '@/components/invite/InviteCard';
import { InviteGate } from '@/components/invite/InviteGate';
import { useRun } from '@/components/invite/run';
import { Btn, Field, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { EASE, kf, useMayPlay } from '@/components/moments/kit';
import { PopIn } from '@/components/ui/motion';
import { useT, type StringKey } from '@/i18n';
import { inviteWords, whatsAppUrl, withLink } from '@/invite/message';
import { useInvites } from '@/invite/useInvites';
import { haptic } from '@/lib/haptics';
import { canShareCards, sharePicture } from '@/lib/share-card';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore, type Language } from '@/store/settings';

const FOLD_MS = 1250;
const LOOK_NAME: Record<CardLook, StringKey> = { bosh: 'invite.lookBosh', toghu: 'invite.lookToghu', night: 'invite.lookNight' };
const LOOK_COLOUR: Record<CardLook, string> = { bosh: '#7c4dff', toghu: '#c8102e', night: '#0f2b5c' };

/** "Your message": the picture and the words a friend gets. Sending folds the picture into a paper plane. */
export default function InviteMessageScreen() {
  const t = useT();
  const router = useRouter();
  const mayPlay = useMayPlay();
  const { state, outcome, refresh } = useInvites();
  const exam = pathInfo(useAcademicProfile().path).short;
  const appLanguage = useSettingsStore((s) => s.language);
  const [language, setLanguage] = useState<Language>(appLanguage);
  const [look, setLook] = useState<CardLook>('bosh');
  const [typed, setTyped] = useState<Partial<Record<Language, string>>>({});
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const fold = useRun(FOLD_MS, { rest: 'start' });
  const shot = useRef<HostInstance>(null);
  const p = kp();
  const s = soft();

  const back = () => (router.canGoBack() ? router.back() : router.replace('/invite'));
  const code = state?.code ?? '';
  const words = typed[language] ?? inviteWords(language, exam, code);

  /** The plane leaves first, then the other app opens. */
  const send = async (open: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    haptic.tap();
    if (mayPlay) {
      fold.play();
      await new Promise((done) => setTimeout(done, FOLD_MS));
    }
    setSent(true);
    await open().catch(() => undefined);
    setBusy(false);
  };
  const more = () => Share.share({ message: withLink(words, code) });
  const whatsApp = () => Linking.openURL(whatsAppUrl(withLink(words, code))).catch(more);
  const picture = async () => {
    if (busy) return;
    setBusy(true);
    await sharePicture(shot, CARD, t('invite.sharePicture')).catch(() => undefined);
    setBusy(false);
  };

  const card = useAnimatedStyle(() => {
    const v = fold.t.value;
    if (sent) return { opacity: 0 };
    return {
      opacity: kf(v, FOLD_MS, [[34, 1], [44, 0]]),
      transform: [{ scaleX: kf(v, FOLD_MS, [[0, 1], [44, 0.2]], EASE.inOut) }, { scaleY: kf(v, FOLD_MS, [[0, 1], [22, 0.5], [44, 0.28]], EASE.inOut) }, { rotate: `${kf(v, FOLD_MS, [[0, 0], [44, -12]], EASE.inOut)}deg` }],
    };
  }, [sent]);
  const plane = useAnimatedStyle(() => {
    const v = fold.t.value;
    if (sent) return { opacity: 0 };
    return {
      opacity: kf(v, FOLD_MS, [[34, 0], [42, 1], [94, 1], [100, 0]]),
      transform: [{ translateX: kf(v, FOLD_MS, [[44, 0], [58, -30], [100, 230]], EASE.in) }, { translateY: kf(v, FOLD_MS, [[44, 0], [58, 16], [100, -190]], EASE.in) }, { rotate: `${kf(v, FOLD_MS, [[44, 0], [58, 14], [100, -14]], EASE.inOut)}deg` }, { scale: kf(v, FOLD_MS, [[34, 0.6], [48, 1.1], [100, 0.7]], EASE.out) }],
    };
  }, [sent]);

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        state ? (
          <SoftFoot style={{ gap: 6 }}>
            <Btn tone="gold" icon="send" label={t('invite.whatsapp')} disabled={busy} onPress={() => void send(whatsApp)} />
            <Row gap={10}>
              {canShareCards ? <Btn sm flex tone="lilac" label={t('invite.sharePicture')} disabled={busy} onPress={() => void picture()} /> : null}
              <Btn sm flex tone="lilac" label={t('invite.moreApps')} disabled={busy} onPress={() => void send(more)} />
            </Row>
          </SoftFoot>
        ) : undefined
      }
    >
      <TitleRow title={t('invite.message')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <InviteGate state={state} outcome={outcome} onRetry={() => void refresh()}>
          {() => (
            <>
              <Choices
                label={t('invite.message')}
                items={[
                  { key: 'en', label: t('invite.english') },
                  { key: 'fr', label: t('invite.french') },
                ]}
                value={language}
                onChange={(v) => setLanguage(v as Language)}
                height={44}
                size={15}
              />
              <View style={{ alignItems: 'center' }}>
                <View style={{ width: CARD.w, height: CARD.h + 5 }}>
                  <Animated.View accessible accessibilityRole="image" accessibilityLabel={`${words}`} style={[{ borderRadius: 22, overflow: 'hidden', boxShadow: `0 5px 0 0 ${s.bigLip}` }, card]}>
                    <InviteCard code={code} look={look} language={language} shot={shot} />
                  </Animated.View>
                  {sent ? (
                    <PopIn style={{ position: 'absolute', left: 0, right: 0, top: 0, height: CARD.h }}>
                      <Pressable accessibilityRole="button" accessibilityLabel={`${t('invite.sent')}. ${t('invite.sentBody')}`} onPress={() => setSent(false)} style={{ flex: 1, borderRadius: 22, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 20, boxShadow: `0 5px 0 0 ${s.bigLip}` }}>
                        <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: '#11803c', alignItems: 'center', justifyContent: 'center' }}>
                          <Ms name="done_all" size={34} color="#ffffff" />
                        </View>
                        <T size={19} lh={25} w="900" center>
                          {t('invite.sent')}
                        </T>
                        <T size={15} lh={21} w="700" center color={p.sub}>
                          {t('invite.sentBody')}
                        </T>
                      </Pressable>
                    </PopIn>
                  ) : null}
                  <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: CARD.w / 2 - 48, top: CARD.h / 2 - 42 }, plane]}>
                    <Svg width={96} height={84} viewBox="0 0 96 84">
                      <Path d="M4 40L92 4 62 78 44 52z" fill="#ffffff" stroke="#cfc6f5" strokeWidth={2} strokeLinejoin="round" />
                      <Path d="M92 4L44 52l-4 24 12-14z" fill="#d9ceff" />
                      <Path d="M4 40L92 4 44 52z" fill="#f4f0ff" />
                    </Svg>
                  </Animated.View>
                </View>
              </View>
              <Row gap={10} accessibilityRole="radiogroup">
                {LOOKS.map((l) => (
                  <Pressable
                    key={l}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: l === look }}
                    accessibilityLabel={t(LOOK_NAME[l])}
                    onPress={() => {
                      haptic.select();
                      setSent(false);
                      setLook(l);
                    }}
                    style={{ flex: 1 }}
                  >
                    <View style={{ height: 50, borderRadius: 16, borderWidth: 3, borderColor: l === look ? '#7c4dff' : p.card, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
                      <View style={{ width: 20, height: 20, borderRadius: 7, backgroundColor: LOOK_COLOUR[l] }} />
                      <T size={14} lh={18} w="900" numberOfLines={1}>
                        {t(LOOK_NAME[l])}
                      </T>
                    </View>
                  </Pressable>
                ))}
              </Row>
              <T size={16} lh={21} w="900">
                {t('invite.words')}
              </T>
              <Field
                accessibilityLabel={t('invite.words')}
                multiline
                maxLength={400}
                value={words}
                onChangeText={(v) => setTyped((all) => ({ ...all, [language]: v }))}
                style={{ ...softField(), height: 148, marginTop: -6, padding: 14, borderRadius: 18, fontSize: 16, lineHeight: 23 }}
              />
            </>
          )}
        </InviteGate>
      </View>
    </Screen>
  );
}
