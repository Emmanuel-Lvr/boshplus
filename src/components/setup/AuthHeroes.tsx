import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { images } from '@/assets';
import { K, Ms, T } from '@/components/kit';
import { Moves, POP } from '@/components/onboarding/introMotion';
import { CARD_W } from '@/components/setup/SetupCard';
import { LoginCard } from '@/components/setup/LoginCard';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { isDark } from '@/theme';

/*
 * The pictures at the top of the other sign-in screens (restoring, the 6-digit code, the three-stop password reset), drawn
 * in the setup flow's look: each sits where the player card sits, on the 390 × 250 board of SetupFrame, with Ollie to
 * the right. Everything comes to rest on whole pixels with no scale or turn left over, so text stays sharp on iOS.
 */

/* ---------- Restoring: the card unlocks and the saved progress flies home into it ---------- */

/** Where each piece lands on the card's chip row, measured from the cloud it leaves. */
const HOMING = [
  { art: 'ui-xp', dx: -170, dy: 100 },
  { art: 'ui-streak', dx: -122, dy: 108 },
  { art: 'quest-lesson', dx: -74, dy: 100 },
  { art: 'review-cards', dx: -28, dy: 108 },
] as const;
const FLIGHT = 2800;

/**
 * Right after logging in. The locked card from Log In swoops in already unlocked and its padlock tumbles off; a cloud
 * appears and the four kinds of progress (XP, streak, lessons, flashcards) fly out of it one after another, arc over
 * and drop into the card, for as long as the download takes. Nothing claims to be finished: the stream just keeps
 * coming until the app moves on. When the download failed, the cloud shakes with a broken link and nothing flies.
 */
export function RestoreHero({ failed }: { failed: boolean }) {
  return (
    <View style={{ width: CARD_W + 20, height: 212 }}>
      <View style={{ position: 'absolute', left: 0, top: 62 }}>
        <LoginCard busy={false} open />
        {/* A soft glow around the card each time a piece lands (one every 700 ms, the same beat as the stream). */}
        {failed ? null : (
          <Moves frames={{ opacity: [0, 0.9, 0] }} duration={700} delay={1500 + FLIGHT * 0.55} loop pointerEvents="none" style={{ position: 'absolute', left: -4, top: -4, right: -4, bottom: -4, borderRadius: 26, borderWidth: 3, borderColor: isDark() ? 'rgba(201,182,255,0.55)' : 'rgba(124,77,255,0.35)' }} />
        )}
      </View>

      {/* The cloud the progress comes home from. */}
      <Moves frames={POP} duration={520} delay={900} origin="bottom" style={{ position: 'absolute', left: 238, top: -4 }}>
        <Moves key={failed ? 'stuck' : 'float'} frames={failed ? { x: [0, -5, 5, -3, 0] } : { y: [0, -5, 0] }} duration={failed ? 600 : 2400} delay={failed ? 1500 : 1400} loop ease="inOut" snap={!failed}>
          <Image source={ICON_ART[failed ? 'icon-sync-failed' : 'icon-cloud-sync']} contentFit="contain" style={{ width: 60, height: 60 }} accessible={false} />
        </Moves>
      </Moves>

      {failed
        ? null
        : HOMING.map((piece, i) => (
            // Each piece: appears at the cloud, arcs up and over, drops into its chip with a squash, then melts in.
            <Moves
              key={piece.art}
              frames={{ x: [0, -6, piece.dx * 0.55, piece.dx, piece.dx], y: [0, -14, -34, piece.dy, piece.dy], scale: [0.3, 1, 1.15, 0.8, 0.8], rotate: [0, -12, -24, 0, 0], opacity: [0, 1, 1, 1, 0] }}
              at={[0, 0.1, 0.32, 0.55, 0.75]}
              duration={FLIGHT}
              delay={1500 + i * (FLIGHT / 4)}
              loop
              pointerEvents="none"
              style={{ position: 'absolute', left: 252, top: 18, opacity: 0 }}
            >
              <Image source={ICON_ART[piece.art]} contentFit="contain" style={{ width: 30, height: 30 }} accessible={false} />
            </Moves>
          ))}

      {/* Two little sparkles keep twinkling by the card. */}
      {failed
        ? null
        : [
            { left: -6, top: 46, delay: 2000 },
            { left: 196, top: 190, delay: 3100 },
          ].map((s) => (
            <Moves key={s.left} frames={{ scale: [0, 1, 0], rotate: [0, 45, 90], opacity: [0, 1, 0] }} duration={1300} delay={s.delay} loop pointerEvents="none" style={{ position: 'absolute', left: s.left, top: s.top, opacity: 0 }}>
              <Image source={ICON_ART['ui-sparkles']} contentFit="contain" style={{ width: 22, height: 22 }} accessible={false} />
            </Moves>
          ))}
    </View>
  );
}

/* ---------- The 6-digit code: a letter flies in, opens, and its slots light up as you type ---------- */

const ENV_W = 220;
const ENV_H = 132;

/**
 * For every "type the 6 digits" step (a new phone, a new account, a password reset). An envelope flies in from the right
 * and lands with a bump, its flap folds open, and a letter rises out with six empty slots. Each digit typed below lights
 * one slot with a pop, so the picture follows the typing; while the code is being checked a light sweeps across them.
 */
export function MailHero({ filled, busy }: { filled: number; busy: boolean }) {
  const t = useT();
  const dark = isDark();
  const paper = dark ? '#2a2450' : '#ffffff';
  const slots = Array.from({ length: 6 }, (_, i) => i < filled);
  return (
    <View style={{ width: CARD_W, height: 210 }}>
      {/* Speed lines behind the envelope as it arrives. */}
      {[0, 1, 2].map((i) => (
        <Moves key={i} frames={{ x: [120, 40, 10], opacity: [0, 0.8, 0], scaleX: [0.4, 1, 0.3] }} duration={650} delay={260 + i * 60} origin="left" pointerEvents="none" style={{ position: 'absolute', left: 150, top: 96 + i * 22, width: 46 - i * 8, height: 6, borderRadius: 3, backgroundColor: dark ? 'rgba(201,182,255,0.5)' : 'rgba(124,77,255,0.3)', opacity: 0 }} />
      ))}

      <Moves frames={{ x: [230, -10, 3, 0], y: [-90, 8, -2, 0], rotate: [18, -5, 2, 0], opacity: [0, 1, 1, 1] }} at={[0, 0.62, 0.84, 1]} duration={820} delay={200} style={{ position: 'absolute', left: 18, top: 66 }}>
        <Moves frames={{ y: [0, -5, 0] }} duration={3600} delay={2600} loop ease="inOut" snap>
          <View style={{ width: ENV_W, height: ENV_H }}>
            {/* Inside of the envelope. */}
            <View style={{ position: 'absolute', left: 0, top: 0, width: ENV_W, height: ENV_H, borderRadius: 16, backgroundColor: '#4a22c2' }} />
            {/* The opened flap, folding up behind the letter. */}
            <Moves frames={{ scaleY: [0, 0, 1], opacity: [0, 1, 1] }} at={[0, 0.5, 1]} duration={520} delay={1050} origin="bottom" style={{ position: 'absolute', left: 0, top: -64, opacity: 0 }}>
              <Svg width={ENV_W} height={66}>
                <Path d={`M8 66 Q0 66 6 58 L100 6 Q110 0 120 6 L214 58 Q220 66 212 66 Z`} fill="#5b2fd6" />
              </Svg>
            </Moves>
            {/* The letter, rising out once the flap is open. */}
            <Moves frames={{ y: [70, -62] }} duration={650} delay={1500} ease="out" style={{ position: 'absolute', left: 14, top: 10 }}>
              <View style={{ width: ENV_W - 28, height: 118, borderRadius: 14, backgroundColor: paper, paddingTop: 10, alignItems: 'center', gap: 8, boxShadow: '0 4px 10px rgba(40,20,120,0.15)' }}>
                <T k="tag" size={10} lh={13} w="900" color={dark ? '#c9b6ff' : '#5b2fd6'} maxFontSizeMultiplier={1} style={{ letterSpacing: 1.2 }}>
                  {t('auth.hero.secret')}
                </T>
                <View style={{ flexDirection: 'row', gap: 5 }}>
                  {slots.map((on, i) => (
                    <View key={i} style={{ width: 22, height: 28, borderRadius: 7, backgroundColor: dark ? '#1c1838' : '#f1ecff', borderWidth: 1.5, borderColor: dark ? '#4a4566' : '#d9ceff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                      {on ? (
                        <Moves frames={{ scale: [0, 1.35, 1], opacity: [0, 1, 1] }} duration={320} style={{ width: 20, height: 26, borderRadius: 6, backgroundColor: K.violet, alignItems: 'center', justifyContent: 'center' }}>
                          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#ffffff' }} />
                        </Moves>
                      ) : null}
                    </View>
                  ))}
                </View>
                {/* Checking: a light runs across the slots. */}
                {busy ? <Moves frames={{ x: [-120, 120] }} duration={900} loop ease="inOut" pointerEvents="none" style={{ position: 'absolute', top: 30, left: 70, width: 40, height: 34, backgroundColor: 'rgba(255,255,255,0.55)' }} /> : null}
              </View>
            </Moves>
            {/* The front pocket, over the bottom of the letter. */}
            <Svg width={ENV_W} height={ENV_H} style={{ position: 'absolute', left: 0, top: 0 }}>
              <Path d={`M0 26 L102 86 Q110 91 118 86 L220 26 L220 116 Q220 132 204 132 L16 132 Q0 132 0 116 Z`} fill={K.violet} />
              <Path d={`M0 116 L84 70 M220 116 L136 70`} stroke="rgba(255,255,255,0.22)" strokeWidth={3} strokeLinecap="round" />
            </Svg>
            {/* The closed flap, folding down out of sight as the envelope opens. */}
            <Moves frames={{ scaleY: [1, 1, 0] }} at={[0, 0.4, 1]} duration={1100} delay={500} origin="top" style={{ position: 'absolute', left: 0, top: 0 }}>
              <Svg width={ENV_W} height={84}>
                <Path d={`M0 16 Q0 0 16 0 L204 0 Q220 0 220 16 L120 78 Q110 84 100 78 Z`} fill="#8f66ff" />
              </Svg>
            </Moves>
          </View>
        </Moves>
      </Moves>

      {/* A wax-seal tick pops on the envelope once all six digits are in. */}
      {filled >= 6 ? (
        <Moves frames={{ scale: [0, 1.3, 1], rotate: [-30, 10, 0], opacity: [0, 1, 1] }} duration={420} style={{ position: 'absolute', left: 18 + ENV_W / 2 - 18, top: 66 + 84 }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffc83d', borderWidth: 3, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
            <Ms name="check" size={20} color="#2a1c00" />
          </View>
        </Moves>
      ) : null}

      {/* Sparkles as the letter comes out. */}
      {[
        { left: 4, top: 22, delay: 2050 },
        { left: 214, top: 14, delay: 2200 },
      ].map((s) => (
        <Moves key={s.left} frames={{ scale: [0, 1.2, 0], rotate: [0, 60, 120], opacity: [0, 1, 0] }} duration={900} delay={s.delay} pointerEvents="none" style={{ position: 'absolute', left: s.left, top: s.top, opacity: 0 }}>
          <Image source={ICON_ART['ui-sparkles']} contentFit="contain" style={{ width: 24, height: 24 }} accessible={false} />
        </Moves>
      ))}
    </View>
  );
}

/* ---------- The password reset: three stops on a little path, Ollie hopping along ---------- */

const NODES = [
  { x: 44, y: 62, art: 'icon-mail', fill: '#3d5afe', ring: 'rgba(61,90,254,0.35)' },
  { x: 134, y: 44, art: 'icon-safe', fill: '#7c4dff', ring: 'rgba(124,77,255,0.35)' },
  { x: 224, y: 62, art: 'ui-lock', fill: '#ffc83d', ring: 'rgba(255,200,61,0.45)' },
] as const;
const SEGMENTS = ['M44 62 C 74 24, 104 20, 134 44', 'M134 44 C 164 68, 194 92, 224 62'];
const STRENGTH = ['#ff5c8a', '#ff9f1c', '#22c55e'];

/**
 * The forgotten password as three stops on a path, like Learn's quest path: email, the code, a new password. Stops passed
 * turn green with a tick and the path behind them fills in; Ollie's face hops along the path to the stop you are on,
 * which pings in its colour. On the last stop a ring round the padlock fills (red, orange, green) as the new password
 * gets stronger.
 */
export function ResetPathHero({ at, level = 0 }: { at: 1 | 2 | 3; level?: number }) {
  const t = useT();
  const dark = isDark();
  const labels = [t('auth.hero.stopEmail'), t('auth.hero.stopCode'), t('auth.hero.stopPassword')];
  const here = NODES[at - 1];
  const from = NODES[Math.max(at - 2, 0)];
  const ring = 2 * Math.PI * 30;
  return (
    <Moves frames={{ y: [-60, 6, 0], opacity: [0, 1, 1], rotate: [-6, 1, 0] }} at={[0, 0.7, 1]} duration={700} delay={200} style={{ marginTop: 20 }}>
      <Moves frames={{ y: [0, -4, 0] }} duration={3600} delay={1400} loop ease="inOut" snap>
        <View accessible accessibilityLabel={t('auth.hero.stopsA11y', { n: at })} style={{ width: CARD_W, borderRadius: 22, backgroundColor: dark ? '#221d3b' : '#ffffff', boxShadow: '0 16px 34px rgba(40,20,120,0.16)', overflow: 'hidden' }}>
          <View style={{ height: 34, backgroundColor: K.violet, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12 }}>
            <Image source={ICON_ART['icon-safe']} contentFit="contain" style={{ width: 20, height: 20 }} />
            <T k="tag" size={11} lh={14} w="900" color="#ffffff" maxFontSizeMultiplier={1} style={{ flex: 1, letterSpacing: 1.2 }}>
              {t('auth.hero.reset')}
            </T>
            <T k="tag" size={11} lh={14} w="900" color="#ffffff" maxFontSizeMultiplier={1} style={{ letterSpacing: 0.8 }}>
              {t('auth.hero.stop', { n: at })}
            </T>
          </View>

          <View style={{ height: 112 }}>
            <Svg width={CARD_W} height={112} style={{ position: 'absolute' }}>
              {SEGMENTS.map((d, i) => (
                <Path key={`dash${i}`} d={d} stroke={dark ? '#4a4566' : '#d9ceff'} strokeWidth={4} strokeDasharray="2 9" strokeLinecap="round" fill="none" />
              ))}
            </Svg>
            {/* The path already walked: solid violet. */}
            {SEGMENTS.slice(0, at - 1).map((d, i) => (
              <Moves key={`walked${i}`} frames={{ opacity: [0, 1] }} duration={500} delay={500 + i * 150} style={{ position: 'absolute', left: 0, top: 0, opacity: 0 }}>
                <Svg width={CARD_W} height={112}>
                  <Path d={d} stroke={K.violet} strokeWidth={5} strokeLinecap="round" fill="none" />
                </Svg>
              </Moves>
            ))}

            {NODES.map((node, i) => {
              const n = i + 1;
              const done = n < at;
              const now = n === at;
              return (
                <View key={node.art} style={{ position: 'absolute', left: node.x - 40, top: node.y - 22, width: 80, alignItems: 'center' }}>
                  {now ? <Moves frames={{ scale: [1, 1.8], opacity: [0.8, 0] }} duration={1500} delay={1400} loop pointerEvents="none" style={{ position: 'absolute', left: 18, top: 0, width: 44, height: 44, borderRadius: 22, backgroundColor: node.ring }} /> : null}
                  {now && at === 3 ? (
                    // The strength ring round the padlock: one third per lock level, in that level's colour.
                    <Svg width={64} height={64} style={{ position: 'absolute', left: 8, top: -10 }}>
                      <Circle cx={32} cy={32} r={30} stroke={dark ? '#3a3460' : '#ece8f7'} strokeWidth={4} fill="none" />
                      {level > 0 ? <Circle cx={32} cy={32} r={30} stroke={STRENGTH[level - 1]} strokeWidth={4} strokeLinecap="round" fill="none" strokeDasharray={`${(ring * level) / 3} ${ring}`} transform="rotate(-90 32 32)" /> : null}
                    </Svg>
                  ) : null}
                  <Moves key={`${n}-${done}-${now}`} frames={done || now ? POP : { opacity: [0, 1] }} duration={450} delay={300 + i * 120}>
                    <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? '#22c55e' : now ? node.fill : dark ? '#2d2750' : '#ece8f7', boxShadow: `0 4px 0 0 ${done ? '#16a34a' : now ? 'rgba(20,20,43,0.25)' : dark ? '#1c1838' : '#dcd6f0'}` }}>
                      {done ? <Ms name="check" size={24} color="#ffffff" /> : <Image source={ICON_ART[node.art]} contentFit="contain" style={{ width: 28, height: 28, opacity: now ? 1 : 0.45 }} accessible={false} />}
                    </View>
                  </Moves>
                  <T k="tag" size={10} lh={13} w="900" center color={done ? (dark ? '#6ee7b7' : '#16803c') : now ? (dark ? '#c9b6ff' : '#5b2fd6') : dark ? '#9a94bd' : '#6f6a8c'} maxFontSizeMultiplier={1} style={{ marginTop: 6, letterSpacing: 0.6 }}>
                    {labels[i]}
                  </T>
                </View>
              );
            })}

            {/* Ollie's face hops from the last stop to this one (or drops onto the first), then bobs there. */}
            <Moves
              frames={at === 1 ? { x: [here.x + 6, here.x + 6, here.x + 6], y: [-50, here.y - 36, here.y - 42], opacity: [0, 1, 1] } : { x: [from.x + 6, (from.x + here.x) / 2 + 6, here.x + 6], y: [from.y - 42, Math.min(from.y, here.y) - 72, here.y - 42], opacity: [1, 1, 1] }}
              at={[0, 0.55, 1]}
              duration={750}
              delay={900}
              style={{ position: 'absolute', left: 0, top: 0 }}
            >
              <Moves frames={{ y: [0, -4, 0] }} duration={1600} delay={1800} loop ease="inOut" snap>
                <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: '#ffffff' }} accessible={false} />
              </Moves>
            </Moves>
          </View>
        </View>
      </Moves>
    </Moves>
  );
}
