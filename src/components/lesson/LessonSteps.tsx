import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Ms, T, kp, usePressed } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, Rich, SoftCard } from '@/components/kit/SoftParts';
import { Block } from '@/components/lesson/LessonBlocks';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import type { LessonBlock } from '@/content';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';

/** The parts of the step-by-step lesson (canvas "BoshPlus Lesson + Quiz redesign"). */

const Pill = ({ art, label, gold }: { art: ArtName; label: string; gold?: boolean }) => (
  <View style={{ height: 28, paddingLeft: 5, paddingRight: 11, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: gold ? '#ffc93c' : '#ffffff' }}>
    <ArtIcon name={art} size={20} />
    <T k="lbl" w="900" color={gold ? '#4a3700' : '#191930'} numberOfLines={1}>
      {label}
    </T>
  </View>
);

/** The violet card a lesson opens with: its unit, name, time and XP, and Ollie reading. */
export function LessonHead({ unit, place, title, minutes, xp }: { unit: string; place: string; title: string; minutes: number; /** Null once the XP has been earned. */ xp: number | null }) {
  const t = useT();
  return (
    <View style={{ borderRadius: 24, backgroundColor: '#7c4dff', paddingLeft: 18, paddingRight: 8, paddingTop: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6' }}>
      <View style={{ flex: 1, minWidth: 0, paddingBottom: 16, gap: 4 }}>
        <Eyebrow color="#ffffff">{`${unit} · ${place}`}</Eyebrow>
        <Rich k="h1" size={25} lh={30} text={title} color="#ffffff" accessibilityRole="header" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
          <Pill art="ui-clock" label={t('ls.min', { n: minutes })} />
          {xp === null ? <Pill art="ui-done" label={t('ls.xpDone')} /> : <Pill gold art="ui-xp" label={t('ls.xpOn', { xp })} />}
        </View>
      </View>
      <Image source={images.reading} contentFit="contain" style={{ width: 100, height: 104 }} accessible={false} />
    </View>
  );
}

/** The steps already read, folded into one row that opens them again. */
export function DoneSteps({ label, open, onToggle }: { label: string; open: boolean; onToggle: () => void }) {
  const t = useT();
  const s = soft();
  const { pressed, ...press } = usePressed();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${t(open ? 'ls.foldAway' : 'ls.lookBack')}`}
      accessibilityState={{ expanded: open }}
      onPress={() => {
        haptic.select();
        onToggle();
      }}
      {...press}
      style={{ minHeight: 52, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, backgroundColor: s.track, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.75 : 1 }}
    >
      <ArtIcon name="ui-done" size={24} />
      <T w="800" numberOfLines={2} style={{ flex: 1 }}>
        {label}
      </T>
      <T k="lbl" color={s.ink}>
        {t(open ? 'ls.foldAway' : 'ls.lookBack')}
      </T>
      <Ms name={open ? 'expand_less' : 'expand_more'} size={20} color={s.ink} />
    </Pressable>
  );
}

/** A worked example, a takeaway and a quick check are cards of their own; everything else is read inside a white card. */
const OWN_CARD = new Set<LessonBlock['type']>(['example', 'takeaway', 'check']);

/** One step of the lesson. The step's number goes on its first card. */
export function StepBody({ blocks, label, stepwise }: { blocks: LessonBlock[]; label: string; stepwise?: boolean }) {
  const p = kp();
  const groups: { own: boolean; blocks: LessonBlock[] }[] = [];
  for (const block of blocks) {
    const own = OWN_CARD.has(block.type);
    const last = groups[groups.length - 1];
    if (last && !own && !last.own) last.blocks.push(block);
    else groups.push({ own, blocks: [block] });
  }
  // The number sits on the first card that has room for it (a takeaway has a name of its own).
  const carrier = Math.max(0, groups.findIndex((g) => !g.own || g.blocks[0].type !== 'takeaway'));
  return (
    <View style={{ gap: 14 }}>
      {groups.map((g, i) =>
        g.own ? (
          <Block key={i} block={g.blocks[0]} label={i === carrier ? label : undefined} stepwise={stepwise} />
        ) : (
          <SoftCard key={i} style={{ gap: 12 }}>
            {i === carrier ? <Eyebrow color={p.sub}>{label}</Eyebrow> : null}
            {g.blocks.map((block, b) => (
              <Block key={b} block={block} inCard />
            ))}
          </SoftCard>
        ),
      )}
    </View>
  );
}
