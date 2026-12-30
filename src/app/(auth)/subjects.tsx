import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useRef, useState, type RefObject } from 'react';
import { Pressable, View, type ViewInstance } from 'react-native';

import { pathInfo, sanitizeSubjects, subjectTheme, type Subject } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { K, kp, Ms, T } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { Moves, POP } from '@/components/onboarding/introMotion';
import { useSetupFx } from '@/components/setup/fx';
import { SetupFrame } from '@/components/setup/SetupFrame';
import { describeSubjectContent } from '@/content/availability';
import { AVATAR_ROUTE, subjectsForDraft } from '@/data/onboarding';
import { useT } from '@/i18n';
import { getOnboardingDraft, useDraftPath, useOnboardingStore } from '@/store/onboarding';

const BITS = [0, 60, 120, 180, 240, 300].map((a, i) => ({ x: Math.round(Math.cos((a * Math.PI) / 180) * 34), y: Math.round(Math.sin((a * Math.PI) / 180) * 28), c: [K.xp, K.violet, '#ff5d8f'][i % 3] }));

/** One subject tile: its picture, name and code; picking it bursts a little confetti and sends its sticker to the card. */
function SubjectTile({ subject, index, selected, burst, onToggle }: { subject: Subject; index: number; selected: boolean; burst: number; onToggle: (from: RefObject<ViewInstance | null>) => void }) {
  const p = kp();
  const ref = useRef<ViewInstance>(null);
  const theme = subjectTheme(subject.key);
  const art = subjectArt(subject.id);
  return (
    <Moves frames={{ y: [22, 0], opacity: [0, 1] }} duration={600} delay={550 + Math.min(index, 12) * 40} style={{ flexBasis: '30%', flexGrow: 1, maxWidth: '33%' }}>
      <Moves frames={{ scale: [0.86, 1.05, 1] }} duration={400} trigger={burst}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selected }}
          accessibilityLabel={subject.code ? `${subject.name}, code ${subject.code}` : subject.name}
          onPress={() => onToggle(ref)}
          style={{ minHeight: 96, borderRadius: 18, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: selected ? p.halo : p.card, borderWidth: 2, borderColor: selected ? K.violet : p.line, boxShadow: `0 3px 0 0 ${selected ? '#d9ccff' : p.line}` }}
        >
          <View ref={ref} collapsable={false}>
            {art ? <Image source={art} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors /> : <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: theme.tint, alignItems: 'center', justifyContent: 'center' }}><Ms name={subject.icon} size={22} color={theme.color} fill /></View>}
          </View>
          <T k="sm" size={12} lh={14} w="800" center numberOfLines={3}>
            {subject.name}
          </T>
          {selected ? (
            <Moves frames={POP} duration={350} style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: K.violet, borderWidth: 2, borderColor: p.card, alignItems: 'center', justifyContent: 'center' }}>
              <Ms name="check" size={15} color="#ffffff" />
            </Moves>
          ) : null}
          {burst ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: 30 }}>
              {BITS.map((b, i) => (
                <Moves key={`${burst}-${i}`} frames={{ x: [0, b.x], y: [0, b.y], opacity: [1, 0], rotate: [0, 300] }} duration={600} style={{ position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: b.c }} />
              ))}
            </View>
          ) : null}
        </Pressable>
      </Moves>
    </Moves>
  );
}

function SubjectsBody({ selected, setSelected }: { selected: string[]; setSelected: (fn: (s: string[]) => string[]) => void }) {
  const t = useT();
  const fx = useSetupFx();
  const p = kp();
  const path = useDraftPath();
  const available = subjectsForDraft(getOnboardingDraft());
  const [last, setLast] = useState<{ id: string; n: number } | null>(null);

  const toggle = (subject: Subject, from: RefObject<ViewInstance | null>) => {
    const has = selected.includes(subject.id);
    const art = subjectArt(subject.id);
    setLast((l) => ({ id: subject.id, n: (l?.n ?? 0) + 1 }));
    setSelected((s) => (has ? s.filter((x) => x !== subject.id) : [...s, subject.id]));
    if (has) fx?.drop({ at: 'subs', look: { source: art ?? undefined, icon: art ? undefined : subject.icon, size: 26, bg: art ? undefined : subjectTheme(subject.key).color } });
    else fx?.fly({ from, to: 'subs', look: art ? { source: art, size: 40 } : { icon: subject.icon, size: 40, bg: subjectTheme(subject.key).color }, earned: false, emote: ['star', '#ffb020'] });
  };
  const hint = available.find((s) => s.id === last?.id) ?? available.find((s) => selected.includes(s.id));
  const n = selected.length;

  return (
    <>
      <Moves frames={{ y: [22, 0], opacity: [0, 1] }} duration={600} delay={500} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Moves frames={{ scale: [0.86, 1.05, 1] }} duration={400} trigger={last?.n ?? 0} style={{ height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: n ? p.violetBg : p.track, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {n ? <GameIcon name="check_circle" size={16} /> : <Ms name="check_circle" size={16} color={p.sub} />}
          <T k="lbl" size={13} lh={17} w="900" color={n ? p.violetInk : p.sub} accessibilityLiveRegion="polite">
            {n === 0 ? t('setup.subjects.none') : n === 1 ? t('setup.subjects.one') : t('setup.subjects.many', { n })}
          </T>
        </Moves>
        {path ? (
          <T k="sm" w="700" color={p.sub}>
            {t('setup.subjects.only', { exam: pathInfo(path).short })}
          </T>
        ) : null}
      </Moves>
      {hint ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 18, backgroundColor: p.violetBg }}>
          <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 30, height: 30, borderRadius: 15 }} accessibilityIgnoresInvertColors />
          <T k="sm" style={{ flex: 1 }}>
            <T k="sm" w="900">
              {hint.name}
            </T>
            <T k="sm" color={p.sub}>
              {` · ${describeSubjectContent(hint)}`}
            </T>
          </T>
        </View>
      ) : null}
      <View accessibilityRole="list" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {available.map((s, i) => (
          <SubjectTile key={s.id} subject={s} index={i} selected={selected.includes(s.id)} burst={last?.id === s.id && selected.includes(s.id) ? last.n : 0} onToggle={(from) => toggle(s, from)} />
        ))}
      </View>
    </>
  );
}

/** The last personalisation step: the subjects of the path chosen earlier. Each one picked flies onto the card as a sticker. */
export default function SubjectsScreen() {
  const router = useRouter();
  const t = useT();
  const specialization = useOnboardingStore((s) => s.specialization);
  const path = useDraftPath();
  // Only the subjects of the academic path chosen earlier are offered. Nothing is preselected.
  const [selected, setSelected] = useState<string[]>(() => sanitizeSubjects(path ?? 'GCE_OL', getOnboardingDraft().subjects, specialization ?? undefined));

  const finish = () => {
    useOnboardingStore.getState().setSubjects(path ? sanitizeSubjects(path, selected, specialization ?? undefined) : []);
    router.push(AVATAR_ROUTE as never);
  };
  const n = selected.length;

  return (
    <SetupFrame
      step="subjects"
      pose={images.books}
      eyebrow={t('setup.subjects.eyebrow')}
      title={[t('setup.subjects.t1'), t('setup.subjects.t2')]}
      active="subs"
      card={{ subjects: selected }}
      onSkip={finish}
      cta={{ label: t('setup.continue'), offLabel: t('setup.subjects.off'), on: n > 0, onPress: finish }}
    >
      <SubjectsBody selected={selected} setSelected={setSelected} />
    </SetupFrame>
  );
}
