import { Image, type ImageSource } from 'expo-image';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { View, type ViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { K, Ms, T } from '@/components/kit';
import { Moves } from '@/components/onboarding/introMotion';
import { hasArt, ICON_ART } from '@/components/ui/ArtIcon';
import { GameIcon, gamePicture } from '@/components/ui/GameIcon';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';

/**
 * The setup flow's reward moment (canvas "BoshPlus setup flow: build your player card"). Every answer runs the same chain
 * of about 1.5 seconds: the picked picture arcs up into its slot on the player card, a ring and eight rays burst there, the
 * card thuds, an XP coin spins up to the counter (only when the answer pays XP), the counter rolls, the bar fills, Ollie
 * hops with a little bubble, and the Continue button wakes up. `beat` goes up once a pick; the pieces on screen play on it.
 * With Reduce Motion on (and in tests) nothing flies: the card simply shows the answer.
 */

/** The places on the screen a picture can fly to: the card's slots, and the XP counter in the top bar. */
export type SlotKey = 'exam' | 'level' | 'date' | 'subs' | 'avatar' | 'status' | 'name' | 'xp';

/** What flies: a picture, a letter or an icon, on a tile of `size` points. */
export interface FlyLook {
  source?: ImageSource | number;
  text?: string;
  icon?: string;
  size?: number;
  round?: boolean;
  bg?: string;
}

type Box = { x: number; y: number; w: number; h: number };
type Shot = { id: number; kind: 'fly' | 'drop'; sx: number; sy: number; dx: number; dy: number; look: FlyLook; coin: boolean; cx: number; cy: number };

/** Timing of the chain, in ms from the tap. */
export const FX = { land: 620, coin: 900, roll: 1350, fill: 1450, wake: 1550 } as const;

interface SetupFx {
  beat: number;
  /** The slot the last pick filled, so only that one stamps in. */
  fresh: SlotKey | null;
  emote: { icon: string; color: string } | null;
  slot: (key: SlotKey) => RefObject<ViewInstance | null>;
  /** A pick: the chain plays; `earned` adds the coin and the reward sound. */
  fly: (o: { from?: RefObject<ViewInstance | null> | null; to: SlotKey; look?: FlyLook; earned: boolean; emote?: [string, string] }) => void;
  /** Something taken off the card falls away. */
  drop: (o: { at: SlotKey; look: FlyLook }) => void;
}

const Ctx = createContext<SetupFx | null>(null);
export const useSetupFx = () => useContext(Ctx);

const where = (v: ViewInstance | null | undefined) =>
  new Promise<Box | null>((resolve) => {
    if (!v || typeof v.measureInWindow !== 'function') return resolve(null);
    v.measureInWindow((x: number, y: number, w: number, h: number) => resolve(w || h ? { x, y, w, h } : null));
  });

export function SetupFxProvider({ children }: { children: ReactNode }) {
  const calm = useReducedMotion();
  const root = useRef<ViewInstance | null>(null);
  const slots = useRef(new Map<SlotKey, RefObject<ViewInstance | null>>());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const next = useRef(1);
  const [beat, setBeat] = useState(0);
  const [fresh, setFresh] = useState<SlotKey | null>(null);
  const [emote, setEmote] = useState<SetupFx['emote']>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const later = useCallback((ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);

  const slot = useCallback((key: SlotKey) => {
    let ref = slots.current.get(key);
    if (!ref) {
      ref = { current: null };
      slots.current.set(key, ref);
    }
    return ref;
  }, []);

  const shoot = useCallback(
    async (kind: Shot['kind'], from: ViewInstance | null | undefined, to: SlotKey, look: FlyLook, coin: boolean) => {
      const [base, a, b, pill] = await Promise.all([where(root.current), where(from), where(slot(to).current), where(slot('xp').current)]);
      if (!base || !b || (kind === 'fly' && !a)) return;
      const tx = b.x - base.x + b.w / 2;
      const ty = b.y - base.y + b.h / 2;
      const sx = kind === 'fly' && a ? a.x - base.x + a.w / 2 : tx;
      const sy = kind === 'fly' && a ? a.y - base.y + a.h / 2 : ty;
      const px = pill ? pill.x - base.x + 16 : tx;
      const py = pill ? pill.y - base.y + pill.h / 2 : ty;
      const id = next.current++;
      setShots((list) => [...list.slice(-3), { id, kind, sx, sy, dx: tx - sx, dy: ty - sy, look, coin, cx: px - tx, cy: py - ty }]);
      later(2200, () => setShots((list) => list.filter((s) => s.id !== id)));
    },
    [later, slot],
  );

  const fly = useCallback<SetupFx['fly']>(
    ({ from, to, look, earned, emote: e }) => {
      setBeat((n) => n + 1);
      setFresh(to);
      setEmote(e ? { icon: e[0], color: e[1] } : null);
      haptic.tap();
      playEvent('chip.on');
      if (earned)
        later(calm ? 0 : FX.roll, () => {
          playEvent('xp.reward');
          haptic.success();
        });
      if (!calm && look) void shoot('fly', from?.current, to, look, earned);
    },
    [calm, later, shoot],
  );

  const drop = useCallback<SetupFx['drop']>(
    ({ at, look }) => {
      haptic.select();
      playEvent('chip.off');
      if (!calm) void shoot('drop', null, at, look, false);
    },
    [calm, shoot],
  );

  const value = useMemo(() => ({ beat, fresh, emote, slot, fly, drop }), [beat, fresh, emote, slot, fly, drop]);
  return (
    <Ctx.Provider value={value}>
      <View ref={root} collapsable={false} style={{ flex: 1 }}>
        {children}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 40 }}>
          {shots.map((s) => (s.kind === 'fly' ? <Flight key={s.id} shot={s} /> : <Fall key={s.id} shot={s} />))}
        </View>
      </View>
    </Ctx.Provider>
  );
}

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];
const RAY_COLOURS = [K.xp, K.violet, '#ff5d8f', K.mint];

/** The illustrated picture for an emote name (an icon picture name, or a font icon name that has a picture). */
export const emoteArt = (name: string) => (hasArt(name) ? ICON_ART[name] : gamePicture(name));

/** The tile that flies: a picture, a letter or an icon. */
function Tile({ look }: { look: FlyLook }) {
  const size = look.size ?? 44;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: look.round ? size / 2 : Math.round(size * 0.28),
        overflow: 'hidden',
        backgroundColor: look.bg ?? 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: look.bg ? '0 10px 20px rgba(40,20,120,0.28)' : undefined,
      }}
    >
      {look.source ? <Image source={look.source} contentFit={look.round ? 'cover' : 'contain'} style={{ width: '100%', height: '100%' }} /> : null}
      {look.text ? (
        <T k="h1" size={Math.round(size * 0.55)} lh={Math.round(size * 0.7)} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
          {look.text}
        </T>
      ) : null}
      {look.icon ? <Ms name={look.icon} size={Math.round(size * 0.6)} color="#ffffff" fill /> : null}
    </View>
  );
}

/** The picture's arc (sideways at an even speed, up with an ease-out, so it curves), then the burst and the coin. */
function Flight({ shot }: { shot: Shot }) {
  const size = shot.look.size ?? 44;
  return (
    <>
      <View style={{ position: 'absolute', left: shot.sx, top: shot.sy }}>
        <Moves frames={{ x: [0, shot.dx] }} duration={660} ease="linear">
          <Moves frames={{ y: [0, shot.dy] }} duration={660} ease="out">
            <Moves
              frames={{ scale: [0.9, 1.35, 0.7, 0.5], rotate: [0, -12, 4, 8], opacity: [1, 1, 1, 0] }}
              at={[0, 0.35, 0.85, 1]}
              duration={660}
              style={{ position: 'absolute', left: -size / 2, top: -size / 2 }}
            >
              <Tile look={shot.look} />
            </Moves>
          </Moves>
        </Moves>
      </View>
      <View style={{ position: 'absolute', left: shot.sx + shot.dx, top: shot.sy + shot.dy }}>
        <Moves
          frames={{ scale: [0.3, 0.4, 2.6], opacity: [0, 0.9, 0] }}
          at={[0, 0.05, 1]}
          duration={600}
          delay={FX.land - 20}
          style={{ position: 'absolute', left: -16, top: -16, width: 32, height: 32, borderRadius: 16, borderWidth: 3, borderColor: K.violet }}
        />
        {RAYS.map((r, i) => (
          <View key={r} style={{ position: 'absolute', left: -2, top: -5, width: 4, height: 10, transform: [{ rotate: `${r}deg` }] }}>
            <Moves frames={{ y: [-8, -10, -30], scaleY: [0.3, 0.5, 1], opacity: [0, 1, 0] }} at={[0, 0.1, 1]} duration={550} delay={FX.land} style={{ width: 4, height: 10, borderRadius: 2, backgroundColor: RAY_COLOURS[i % 4] }} />
          </View>
        ))}
        {shot.coin ? (
          <Moves
            frames={{ x: [0, 0, shot.cx * 0.94, shot.cx], y: [0, -10, shot.cy * 0.94, shot.cy], scale: [0.3, 1.25, 0.7, 0.45], opacity: [0, 1, 1, 0] }}
            at={[0, 0.15, 0.9, 1]}
            duration={800}
            delay={FX.coin}
            ease="inOut"
            style={{ position: 'absolute', left: -17, top: -17 }}
          >
            <Moves frames={{ rotateY: [0, 1080] }} perspective={400} duration={800} delay={FX.coin} ease="linear" style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 14px rgba(20,20,43,0.2)' }}>
              <GameIcon name="bolt" size={26} />
            </Moves>
          </Moves>
        ) : null}
      </View>
    </>
  );
}

/** A sticker or picture taken off the card tumbles down and fades. */
function Fall({ shot }: { shot: Shot }) {
  const size = shot.look.size ?? 26;
  return (
    <View style={{ position: 'absolute', left: shot.sx - size / 2, top: shot.sy - size / 2 }}>
      <Moves frames={{ y: [0, 150], x: [0, 24], rotate: [0, 160], opacity: [1, 0] }} duration={900} ease="in">
        <Tile look={shot.look} />
      </Moves>
    </View>
  );
}
