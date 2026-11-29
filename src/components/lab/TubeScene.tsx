import { Image } from 'expo-image';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { T } from '@/components/kit';
import type { TubeScene as Scene } from '@/lab/tests';

import { TestTube } from './Apparatus';
import { LAB_ASPECT, LAB_PICTURES } from './pictures';

/* The design's test-tube bench (board TestTube): the reagent's dropper bottle with its label, and either the test tube
   (liquid, precipitate, damp litmus at the mouth, a splint, bubbles or a silver mirror) or the flame test, a nichrome
   wire held in the edge of a Bunsen flame. */

const HEIGHT = 260;
const BENCH = 40;

function Wall({ children, label, glow }: { children: React.ReactNode; label: string; glow?: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ height: HEIGHT, borderRadius: 16, overflow: 'hidden', boxShadow: '0 4px 0 0 #e2dfff' }}>
      <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="tw" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#F6F7FA" />
            <Stop offset="1" stopColor="#E4E7EE" />
          </LinearGradient>
          <RadialGradient id="tg" cx="0.6" cy="0.3" r="0.5">
            <Stop offset="0" stopColor={glow ?? '#FFFFFF'} stopOpacity={glow ? 0.28 : 0} />
            <Stop offset="1" stopColor={glow ?? '#FFFFFF'} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={100} height={100} fill="url(#tw)" />
        <Rect x={0} y={0} width={100} height={100} fill="url(#tg)" />
        <Rect x={0} y={100 - (BENCH / HEIGHT) * 100} width={100} height={(BENCH / HEIGHT) * 100} fill="#3A3E46" />
      </Svg>
      {children}
    </View>
  );
}

function Bottle({ name, note }: { name: string; note: string }) {
  const h = 128;
  return (
    <View style={{ alignItems: 'center', gap: 4, width: 92 }}>
      <Image source={LAB_PICTURES.dropperBottle} contentFit="contain" style={{ height: h, width: h * LAB_ASPECT.dropperBottle }} accessibilityIgnoresInvertColors />
      <View style={{ alignItems: 'center', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D9DBE6' }}>
        <T k="tag" w="900" color="#191930" style={{ textTransform: 'none', fontSize: 11 }} numberOfLines={1}>
          {name}
        </T>
        <T k="tag" w="700" color="#5C5F77" style={{ textTransform: 'none', fontSize: 10 }} numberOfLines={1}>
          {note}
        </T>
      </View>
    </View>
  );
}

/** The tube and what happens at its mouth, drawn on one 120 × 220 grid. */
function Tube({ scene }: { scene: Extract<Scene, { kind: 'tube' }> }) {
  const tubeW = 44;
  const tubeH = tubeW / LAB_ASPECT.testTube;
  return (
    <View style={{ width: 120, height: 220, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ width: tubeW, height: tubeH }}>
        <TestTube liquid={scene.liquid} ppt={scene.ppt ?? null} accessibilityLabel="" />
        {scene.mirror ? (
          <Svg width="100%" height="100%" viewBox="0 0 205 900" style={{ position: 'absolute' }}>
            <Defs>
              <LinearGradient id="mir" x1="0" x2="1" y1="0" y2="0">
                <Stop offset="0" stopColor="#8E949E" />
                <Stop offset="0.35" stopColor="#F4F6FA" />
                <Stop offset="0.6" stopColor="#A9AFB8" />
                <Stop offset="1" stopColor="#6E747E" />
              </LinearGradient>
            </Defs>
            <Path d="M30 420 L174 420 L174 838 L166 864 L146 882 L102 892 L60 882 L40 864 L30 838 Z" fill="url(#mir)" opacity={0.92} />
          </Svg>
        ) : null}
        {scene.bubbles ? (
          <Svg width="100%" height="100%" viewBox="0 0 205 900" style={{ position: 'absolute' }}>
            <G fill="#FFFFFF" stroke="#B8C2D8" strokeWidth={3} opacity={0.9}>
              <Circle cx={70} cy={760} r={12} />
              <Circle cx={128} cy={700} r={9} />
              <Circle cx={92} cy={620} r={14} />
              <Circle cx={140} cy={540} r={8} />
              <Circle cx={66} cy={480} r={10} />
              <Circle cx={112} cy={420} r={7} />
            </G>
          </Svg>
        ) : null}
      </View>
      {scene.paper ? (
        <Svg width={120} height={70} style={{ position: 'absolute', top: 220 - tubeH - 52 }} viewBox="0 0 120 70">
          <Rect x={54} y={4} width={12} height={52} rx={2} fill={scene.paper} stroke="#00000022" strokeWidth={1} transform="rotate(12 60 30)" />
        </Svg>
      ) : null}
      {scene.splint ? (
        <Svg width={120} height={90} style={{ position: 'absolute', top: 220 - tubeH - 70 }} viewBox="0 0 120 90">
          <Line x1={110} y1={8} x2={62} y2={66} stroke="#D9B98A" strokeWidth={6} strokeLinecap="round" />
          <Line x1={66} y1={61} x2={60} y2={68} stroke="#2A2420" strokeWidth={6} strokeLinecap="round" />
          {scene.splint === 'glow' ? (
            <>
              <Ellipse cx={58} cy={64} rx={11} ry={15} fill="#FFB35C" opacity={0.95} />
              <Ellipse cx={58} cy={67} rx={5} ry={7} fill="#FFF3D6" />
            </>
          ) : (
            <>
              <Circle cx={58} cy={70} r={6} fill="#FF7A1A" />
              <Path d="M40 60 L30 52 M42 76 L30 82 M58 52 L56 40 M74 60 L84 52 M74 78 L86 84" stroke="#FF7A1A" strokeWidth={3} strokeLinecap="round" />
            </>
          )}
        </Svg>
      ) : null}
    </View>
  );
}

function Flame({ flame, core }: { flame: string; core: string }) {
  const h = 196;
  const w = h * LAB_ASPECT.bunsen;
  return (
    <View style={{ width: 210, height: 220, justifyContent: 'flex-end' }}>
      <View style={{ width: w, height: h, marginLeft: 20 }}>
        <Image source={LAB_PICTURES.bunsen} contentFit="contain" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} accessibilityIgnoresInvertColors />
        <Svg width={w} height={h} viewBox="0 0 388 640" style={{ position: 'absolute' }}>
          <Path d="M138 0 C 104 40, 98 76, 112 102 C 120 118, 156 118, 164 102 C 178 76, 172 40, 138 0 Z" fill={flame} opacity={0.88} />
          <Path d="M138 20 C 124 50, 124 80, 130 98 C 134 106, 142 106, 146 98 C 152 80, 152 50, 138 20 Z" fill={core} opacity={0.85} />
        </Svg>
      </View>
      <Image source={LAB_PICTURES.flameLoop} contentFit="contain" style={{ position: 'absolute', left: 58, top: 22, width: 120, height: 120 / LAB_ASPECT.flameLoop, transform: [{ scaleX: -1 }] }} accessibilityIgnoresInvertColors />
    </View>
  );
}

export function TubeSceneView({ scene, bottle, label }: { scene: Scene; bottle: [string, string]; label: string }) {
  return (
    <Wall label={label} glow={scene.kind === 'flame' ? scene.flame : undefined}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 18, paddingBottom: BENCH - 8 }}>
        <Bottle name={bottle[0]} note={bottle[1]} />
        {scene.kind === 'flame' ? <Flame flame={scene.flame} core={scene.core} /> : <Tube scene={scene} />}
      </View>
    </Wall>
  );
}
