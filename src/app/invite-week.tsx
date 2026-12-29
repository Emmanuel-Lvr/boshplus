import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { Chips, SoftFoot, softPage, SoftState } from '@/components/exam-centre/ExamParts';
import { Heart } from '@/components/invite/GiftArt';
import { InviteGate } from '@/components/invite/InviteGate';
import { useRun, type Run } from '@/components/invite/run';
import { Btn, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard, SoftChip, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { EASE, kf } from '@/components/moments/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { PopIn } from '@/components/ui/motion';
import { useT, type StringKey } from '@/i18n';
import { claimWeek, sendCheer } from '@/invite/store';
import { WEEK_GOAL, WEEK_XP, type CheerKind, type InviteWeek, type InviteWeekDay } from '@/invite/types';
import { useInvites } from '@/invite/useInvites';
import { haptic } from '@/lib/haptics';
import { shortDay } from '@/lib/plain-date';
import { addDays, dayKey } from '@/lib/progress';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

const TOSS_MS = 1500;
const IN_MS = 1300;
const CHEERS: { kind: CheerKind; key: StringKey }[] = [
  { kind: 1, key: 'invite.cheer1' },
  { kind: 2, key: 'invite.cheer2' },
  { kind: 3, key: 'invite.cheer3' },
];

/** "Our first week": the seven days after a gift opened. Each day has two halves, and they join when both friends studied. */
export default function InviteWeekScreen() {
  const t = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { state, outcome, refresh } = useInvites();
  const [picked, setPicked] = useState<string | null>(id || null);
  const weeks = state?.weeks ?? [];
  const week = weeks.find((w) => w.id === picked) ?? weeks[0];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/invite'));
  const page = (footer: ReactNode, children: ReactNode) => (
    <Screen tabBar={false} bottomPad={24} {...softPage()} footer={footer}>
      <TitleRow title={t('invite.firstWeek')} onBack={back} label={t('community.back')} />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        {weeks.length > 1 ? (
          <Chips>
            {weeks.map((w) => (
              <SoftChip key={w.id} label={w.name} on={w.id === week?.id} onPress={() => setPicked(w.id)} />
            ))}
          </Chips>
        ) : null}
        {children}
      </View>
    </Screen>
  );
  if (!week) {
    return page(
      undefined,
      <InviteGate state={state} outcome={outcome} onRetry={() => void refresh()}>
        {() => (
          <SoftState image={images.friends} title={t('invite.weekNone')} body={t('invite.weekNoneBody')}>
            <Btn tone="gold" label={t('invite.whatsapp')} onPress={() => router.replace('/invite-message')} />
          </SoftState>
        )}
      </InviteGate>,
    );
  }
  return <Week key={week.id} week={week} page={page} />;
}

function Week({ week, page }: { week: InviteWeek; page: (footer: ReactNode, children: ReactNode) => ReactNode }) {
  const t = useT();
  const p = kp();
  const avatar = useUserStore((s) => s.avatar);
  const [kind, setKind] = useState<CheerKind>(1);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const toss = useRun(TOSS_MS);
  const enter = useRun(IN_MS, { auto: true, delay: 300 });
  const goal = week.shared >= WEEK_GOAL;
  const today = dayKey();
  const end = addDays(week.start, 6);
  const over = today > end;
  const left = WEEK_GOAL - week.shared;

  const cheer = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    toss.play();
    const ok = await sendCheer(week.id, kind);
    setBusy(false);
    setFailed(!ok);
    if (ok) haptic.success();
    else haptic.warning();
  };
  const claim = async () => {
    if (busy) return;
    setBusy(true);
    const xp = await claimWeek(week.id);
    setBusy(false);
    setFailed(xp === null);
    if (xp) haptic.success();
  };

  const status = goal ? (week.claimed ? t('invite.weekTaken') : t('invite.weekReady')) : over ? t('invite.weekOver') : left === 1 ? t('invite.dayToGo') : t('invite.daysToGo', { n: left });
  const footer = (
    <SoftFoot style={{ gap: 6 }}>
      {failed ? (
        <T size={14} lh={19} w="800" center color={p.roseInk} accessibilityLiveRegion="polite">
          {t('invite.cheerFailed')}
        </T>
      ) : null}
      {goal && !week.claimed ? (
        <Btn tone="gold" label={t('invite.takeXp', { xp: WEEK_XP })} disabled={busy} onPress={() => void claim()} />
      ) : (
        <Btn tone="gold" icon={week.cheered ? 'check' : 'favorite'} iconFill label={week.cheered ? t('invite.cheerSent') : t('invite.cheerOn', { name: week.name })} disabled={busy || week.cheered} onPress={() => void cheer()} />
      )}
    </SoftFoot>
  );

  return page(
    footer,
    <>
      <Together week={week} avatar={avatar} toss={toss} />
      <SoftCard style={{ paddingHorizontal: 10, paddingBottom: 12 }}>
        <Row>
          {week.days.map((d, i) => (
            <Day key={d.day} d={d} i={i} today={d.day === today} future={d.day > today} name={week.name} enter={enter} />
          ))}
        </Row>
        <View style={{ height: 1, backgroundColor: soft().line, marginHorizontal: 6, marginVertical: 12 }} />
        <Row gap={14} wrap style={{ paddingHorizontal: 6 }}>
          <Key color="#7c4dff" label={t('invite.you')} />
          <Key color="#FFC93C" label={week.name} />
          <T size={14} lh={19} w="700" color={p.sub} style={{ flex: 1, minWidth: 130, textAlign: 'right' }}>
            {t('invite.joinedWhen')}
          </T>
        </Row>
      </SoftCard>
      <SoftCard>
        <Row gap={12}>
          <ArtIcon name="ui-xp" size={44} />
          <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
            <T size={17} lh={23} w="900">
              {t('invite.weekGoal', { n: WEEK_GOAL, xp: WEEK_XP })}
            </T>
            <T size={14} lh={19} w="700" color={goal ? soft().doneInk : p.sub}>
              {status}
            </T>
          </View>
        </Row>
      </SoftCard>
      {week.cheered || (goal && !week.claimed) ? null : (
        <Row gap={8} accessibilityRole="radiogroup">
          {CHEERS.map((c) => (
            <Pressable
              key={c.kind}
              accessibilityRole="radio"
              accessibilityState={{ checked: c.kind === kind }}
              accessibilityLabel={t(c.key)}
              onPress={() => {
                haptic.select();
                setKind(c.kind);
              }}
              style={{ flex: 1 }}
            >
              <View style={{ minHeight: 48, paddingHorizontal: 6, paddingVertical: 6, borderRadius: 16, borderWidth: 3, borderColor: c.kind === kind ? '#7c4dff' : p.card, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center' }}>
                <T size={14} lh={18} w="900" center>
                  {t(c.key)}
                </T>
              </View>
            </Pressable>
          ))}
        </Row>
      )}
    </>,
  );
}

const Key = ({ color, label }: { color: string; label: string }) => (
  <Row gap={6}>
    <View style={{ width: 14, height: 14, borderRadius: 5, backgroundColor: color }} />
    <T size={14} lh={19} w="800" color={kp().sub} numberOfLines={1}>
      {label}
    </T>
  </Row>
);

/** The two friends with a rope between them. A cheer is a heart thrown across it; the friend jumps when it lands. */
function Together({ week, avatar, toss }: { week: InviteWeek; avatar: string | null; toss: Run }) {
  const t = useT();
  const [width, setWidth] = useState(358);
  const far = width - 22 - 88 - 18;
  const heart = useAnimatedStyle(() => {
    const v = toss.t.value;
    return { opacity: kf(v, TOSS_MS, [[0, 0], [6, 1], [58, 1], [66, 0]]), transform: [{ translateX: kf(v, TOSS_MS, [[8, 86], [58, far]], EASE.inOut) }, { translateY: kf(v, TOSS_MS, [[0, 70], [8, 60], [33, 100], [58, 62]], EASE.inOut) }, { scale: kf(v, TOSS_MS, [[0, 0.3], [8, 1.2], [33, 1], [58, 0.8]]) }, { rotate: `${kf(v, TOSS_MS, [[8, -12], [58, 14]])}deg` }] };
  });
  const friend = useAnimatedStyle(() => ({ transform: [{ translateY: kf(toss.t.value, TOSS_MS, [[58, 0], [70, -16], [84, 0]], EASE.inOut) }, { scaleY: kf(toss.t.value, TOSS_MS, [[78, 1], [86, 0.94], [96, 1]], EASE.inOut) }] }));
  const said = week.cheer ? CHEERS.find((c) => c.kind === week.cheer) : undefined;
  const words = week.shared === 0 ? t('invite.together0') : week.shared === 1 ? t('invite.together1') : t('invite.togetherN', { n: week.shared });
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 208, borderRadius: 26, backgroundColor: '#7c4dff', marginBottom: 5, boxShadow: '0 5px 0 0 #5a2fd6', overflow: 'hidden' }}>
      <Svg width={width} height={208} style={{ position: 'absolute' }}>
        <Path d={`M0 172c${width / 6}-26 ${width / 3}-26 ${width / 2}-12s${width / 3} 8 ${width / 2}-14v62H0z`} fill="#6a3bef" />
        <Path d={`M98 92Q${width / 2} 144 ${width - 98} 92`} fill="none" stroke="#ffffff" strokeWidth={5} strokeDasharray="2 11" strokeLinecap="round" />
      </Svg>
      <View style={{ position: 'absolute', left: 22, top: 38, alignItems: 'center', width: 94 }}>
        <View style={{ borderRadius: 48, borderWidth: 4, borderColor: '#ffffff' }}>
          <StudentAvatar id={avatar} size={82} />
        </View>
        <T size={17} lh={24} w="900" color="#ffffff" style={{ marginTop: 5 }}>
          {t('invite.you')}
        </T>
      </View>
      <Animated.View style={[{ position: 'absolute', right: 22, top: 38, alignItems: 'center', width: 94 }, friend]}>
        <View style={{ borderRadius: 48, borderWidth: 4, borderColor: '#ffffff' }}>
          <StudentAvatar id={week.avatar} size={82} />
        </View>
        <T size={17} lh={24} w="900" color="#ffffff" numberOfLines={1} style={{ marginTop: 5 }}>
          {week.name}
        </T>
      </Animated.View>
      {said ? (
        <PopIn delay={700} style={{ position: 'absolute', right: 104, top: 14, maxWidth: width - 220 }}>
          <View style={{ paddingVertical: 7, paddingHorizontal: 13, borderRadius: 16, borderBottomRightRadius: 4, backgroundColor: '#ffffff' }}>
            <T size={15} lh={20} w="900" color="#191930">
              {t(said.key)}
            </T>
          </View>
        </PopIn>
      ) : null}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, heart]}>
        <Heart size={36} />
      </Animated.View>
      <T size={17} lh={24} w="900" center color="#ffffff" style={{ position: 'absolute', left: 0, right: 0, bottom: 10 }}>
        {words}
      </T>
    </View>
  );
}

/** One day: the student's half above, the friend's below. They snap together when both studied. */
function Day({ d, i, today, future, name, enter }: { d: InviteWeekDay; i: number; today: boolean; future: boolean; name: string; enter: Run }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const language = useSettingsStore((x) => x.language);
  const both = d.you && d.friend;
  const at = 8 * i;
  const low = useAnimatedStyle(() => ({ transform: [{ translateY: both ? kf(enter.t.value, IN_MS, [[at, 9], [at + 26, 0]], EASE.back) : 9 }] }));
  const whole = useAnimatedStyle(() => ({ transform: [{ scale: both ? kf(enter.t.value, IN_MS, [[at + 14, 1], [at + 24, 1.16], [at + 40, 1]], EASE.inOut) : 1 }] }));
  const label = shortDay(d.day, language);
  return (
    <View accessible accessibilityLabel={t('invite.dayA11y', { day: label, name, you: t(d.you ? 'invite.studied' : 'invite.notYet'), friend: t(d.friend ? 'invite.studied' : 'invite.notYet') })} style={{ flex: 1, alignItems: 'center' }}>
      <Animated.View style={[{ height: 84, alignItems: 'center' }, whole]}>
        <View style={{ width: 34, height: 34, borderTopLeftRadius: 17, borderTopRightRadius: 17, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: d.you ? '#7c4dff' : s.track, alignItems: 'center', justifyContent: 'center', opacity: future ? 0.7 : 1 }}>{d.you ? <Ms name="check" size={18} color="#ffffff" /> : null}</View>
        <Animated.View style={[{ marginTop: 3, width: 34, height: 34, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 17, borderBottomRightRadius: 17, backgroundColor: d.friend ? '#FFC93C' : s.track, alignItems: 'center', justifyContent: 'center', opacity: future ? 0.7 : 1 }, low]}>{d.friend ? <Ms name="check" size={18} color="#4a3700" /> : null}</Animated.View>
      </Animated.View>
      <T size={13} lh={18} w={today ? '900' : '700'} color={today ? p.text : p.sub} maxFontSizeMultiplier={1.1}>
        {label}
      </T>
    </View>
  );
}
