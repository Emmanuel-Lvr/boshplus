import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Btn, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn } from '@/components/kit/SoftParts';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { roomApi, RoomError } from '@/rooms/api';
import { useAccountId } from '@/rooms/useAccount';
import { isDark } from '@/theme';

import { roomColours } from './art';

const DOOR_MS = 1100;
/** The door, its frame and the light on the floor, as drawn. */
const ART_H = 252;

/** The door with Ollie behind it. `open` swings it on its hinges (0 shut, 1 open); `knock` shakes it. */
function Door({ open, knock }: { open: SharedValue<number>; knock: SharedValue<number> }) {
  const door = useAnimatedStyle(() => ({ transform: [{ perspective: 760 }, { rotateY: `${-104 * open.value}deg` }, { rotate: `${knock.value}deg` }] }));
  const host = useAnimatedStyle(() => ({ transform: [{ translateY: 120 * (1 - Math.min(1, Math.max(0, open.value * 1.7 - 0.7))) }] }));
  const spill = useAnimatedStyle(() => ({ opacity: 0.7 * open.value }));
  return (
    <View pointerEvents="none" style={{ width: 172, height: ART_H }}>
      <Animated.View style={[{ position: 'absolute', left: -20, top: 217, width: 212, height: 34, backgroundColor: '#FFE7A3', borderBottomLeftRadius: 60, borderBottomRightRadius: 60 }, spill]} />
      <View style={{ width: 172, height: 217, borderWidth: 10, borderBottomWidth: 0, borderColor: '#fffaf0', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: '#FFE9AE', overflow: 'hidden' }}>
        <Animated.View style={[{ position: 'absolute', left: -4, bottom: -10 }, host]}>
          <Image source={images.wave} contentFit="contain" style={{ width: 160, height: 155 }} accessible={false} />
        </Animated.View>
      </View>
      <Animated.View style={[{ position: 'absolute', left: 10, top: 10, width: 152, height: 207, borderTopLeftRadius: 17, borderTopRightRadius: 17, backgroundColor: '#e08f3f', borderRightWidth: 5, borderRightColor: '#c4742a', transformOrigin: '0% 50%' }, door]}>
        <View style={{ position: 'absolute', left: 41, top: 22, width: 70, height: 62, borderTopLeftRadius: 35, borderTopRightRadius: 35, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, borderWidth: 6, borderColor: '#c4742a', backgroundColor: '#FFE08A' }} />
        <View style={{ position: 'absolute', left: 20, top: 104, width: 108, height: 78, borderRadius: 12, backgroundColor: '#cf7f32' }} />
        <View style={{ position: 'absolute', right: 9, top: 96, width: 15, height: 15, borderRadius: 8, backgroundColor: '#FFC93C', boxShadow: '0 3px 0 0 #a65e1c' }} />
      </Animated.View>
    </View>
  );
}

function Tile({ letter, look }: { letter: string; look: 'plain' | 'bad' | 'good' }) {
  const calm = useReducedMotion();
  const v = useSharedValue(letter ? 1 : 0);
  useEffect(() => {
    if (!letter) v.value = 0;
    else v.value = calm ? 1 : withTiming(1, { duration: 300, easing: Easing.out(Easing.back(1.7)) });
  }, [calm, letter, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: 18 * (1 - v.value) }, { scale: 0.5 + 0.5 * v.value }] }));
  const p = kp();
  const dark = isDark();
  const [bg, ink] = look === 'bad' ? (dark ? [p.roseBg, p.roseInk] : ['#ffe3e8', '#b3123a']) : look === 'good' ? (dark ? [p.mintBg, p.mintInk] : ['#d7f5e6', '#04694b']) : [p.card, p.text];
  return (
    <View style={{ flex: 1, maxWidth: 52, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, boxShadow: `0 4px 0 0 ${soft().lip}` }}>
      <Animated.View style={style}>
        <T size={28} lh={34} w="900" color={ink} maxFontSizeMultiplier={1}>
          {letter}
        </T>
      </Animated.View>
    </View>
  );
}

type State = 'typing' | 'knocking' | 'bad' | 'found';

/** The room's code goes in, the door opens (canvas "BoshPlus Study Room redesign", board 2). `invited` is a code from a link. */
export function JoinRoom({ invited = '' }: { invited?: string }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const calm = useReducedMotion();
  const account = useAccountId();
  const [code, setCode] = useState(invited);
  const [state, setState] = useState<State>('typing');
  const [message, setMessage] = useState<string | null>(null);
  const [space, setSpace] = useState(ART_H + 20);
  const input = useRef<TextInputInstance>(null);
  const open = useSharedValue(0);
  const knock = useSharedValue(0);
  const shake = useSharedValue(0);
  const [misses, setMisses] = useState(0);
  useEffect(() => {
    if (misses > 0 && !calm) shake.value = withSequence(...[-8, 8, -8, 8, 0].map((to) => withTiming(to, { duration: 90 })));
  }, [calm, misses, shake]);
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const p = kp();
  const c = roomColours();

  // Back on this screen later (the student came out of the room): the door is shut again.
  const going = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (going.current && clearTimeout(going.current)), []);

  const go = async () => {
    if (state === 'knocking' || state === 'found') return;
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setState('bad');
      setMessage(t('sr.codeShape'));
      return;
    }
    setState('knocking');
    setMessage(null);
    if (!calm) knock.value = withSequence(...[-1.2, 1.2, -1.2, 1.2, 0].map((to) => withTiming(to, { duration: 80 })));
    try {
      const { room } = await roomApi.join(code);
      haptic.success();
      setState('found');
      const enter = () => {
        router.push({ pathname: '/study-tools/room-live', params: { id: room.id } });
        setState('typing');
        open.value = 0;
      };
      if (calm) enter();
      else {
        input.current?.blur();
        open.value = withDelay(150, withTiming(1, { duration: DOOR_MS, easing: Easing.inOut(Easing.cubic) }));
        going.current = setTimeout(enter, DOOR_MS + 450);
      }
    } catch (e) {
      haptic.error();
      setState('bad');
      setMessage(e instanceof RoomError ? (e.code === 'not_found' ? t('sr.badCode') : e.message) : t('sr.joinFail'));
      setMisses((n) => n + 1);
    }
  };

  const dark = isDark();
  const ready = Boolean(account) && code.length === 6 && state !== 'knocking' && state !== 'found' && state !== 'bad';
  const fromLink = invited !== '' && code === invited;
  const words = !account ? t('sr.signInJoin') : state === 'found' ? t('sr.found') : state === 'knocking' ? t('sr.knocking') : (message ?? t('sr.askCode'));
  const wordsInk = state === 'bad' ? (dark ? p.roseInk : '#b3123a') : state === 'found' ? (dark ? p.mintInk : '#04694b') : p.sub;
  const scale = Math.max(0.3, Math.min(1, space / (ART_H + 8)));
  return (
    <View style={{ flex: 1, backgroundColor: c.wall }}>
      <View style={{ height: insets.top + 56 }} />
      <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setSpace(Math.round(e.nativeEvent.layout.height))}>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 34 * scale + 7, backgroundColor: c.floor, borderTopWidth: 7, borderTopColor: c.skirt }} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
          <View style={{ transformOrigin: '50% 100%', transform: [{ scale }] }}>
            <Door open={open} knock={knock} />
          </View>
        </View>
      </View>
      <View style={{ borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: soft().page, paddingHorizontal: 16, paddingTop: 16, paddingBottom: keyboard > 0 ? keyboard + 12 : Math.max(20, insets.bottom + 8), gap: 12 }}>
        <T size={21} lh={27} w="900" center accessibilityRole="header">
          {fromLink ? t('sr.invited') : t('sr.typeCode')}
        </T>
        <Pressable accessible={false} onPress={() => input.current?.focus()} style={{ width: '100%', maxWidth: 380, alignSelf: 'center' }}>
          <Animated.View style={[{ flexDirection: 'row', justifyContent: 'center', gap: 7, paddingBottom: 4 }, row]}>
            {[0, 1, 2].map((i) => (
              <Tile key={i} letter={code[i] ?? ''} look={state === 'bad' ? 'bad' : state === 'found' ? 'good' : 'plain'} />
            ))}
            <View style={{ width: 5 }} />
            {[3, 4, 5].map((i) => (
              <Tile key={i} letter={code[i] ?? ''} look={state === 'bad' ? 'bad' : state === 'found' ? 'good' : 'plain'} />
            ))}
          </Animated.View>
          <TextInput
            ref={input}
            value={code}
            onChangeText={(text) => {
              setCode(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
              setState('typing');
              setMessage(null);
            }}
            onSubmitEditing={() => void go()}
            autoFocus={invited === '' && Boolean(account)}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            returnKeyType="go"
            caretHidden
            // Room for a code pasted with spaces or a dash in it.
            maxLength={12}
            accessibilityLabel={t('sr.code')}
            style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, color: 'transparent', opacity: 0.02 }}
          />
        </Pressable>
        <T size={15} lh={21} w="800" color={wordsInk} center accessibilityLiveRegion="polite">
          {words}
        </T>
        <Btn tone="gold" label={t('sr.goIn')} disabled={!ready} onPress={() => void go()} />
      </View>
      <View style={{ position: 'absolute', left: 16, right: 16, top: insets.top + 6, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <RoundBtn icon="arrow_back" label={t('sr.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/study-tools'))} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <View style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 20, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${soft().lip}` }}>
            <T size={16} lh={21} w="900" numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {t('sr.joinTitle')}
            </T>
          </View>
        </View>
        <View style={{ width: 44 }} />
      </View>
    </View>
  );
}
