import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { getSpecialization, getSubjectsForAcademicPath, subjectTheme } from '@/academic';
import { programmeArt, subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { avatarImage } from '@/avatars';
import { K, Ms, T } from '@/components/kit';
import { Moves, POP } from '@/components/onboarding/introMotion';
import { FX, useSetupFx, type SlotKey } from '@/components/setup/fx';
import { ICON_ART } from '@/components/ui/ArtIcon';
import { resolveAcademicPath, yearGroups, type ExamFamily } from '@/data/onboarding';
import { useT, type StringKey } from '@/i18n';
import { useOnboardingStore } from '@/store/onboarding';
import { isDark } from '@/theme';

/** The card's header colour, by exam: violet for the GCE, amber for HND, teal for BTS; slate until one is picked. */
export const FAMILY_COLOUR: Record<ExamFamily, string> = { gce: '#7c4dff', hnd: '#b45f00', bts: '#0f766e' };
const BLANK_HEAD = '#6f6a8c';
export const FAMILY_ART: Record<ExamFamily, number> = { gce: ICON_ART['path-gce'], hnd: ICON_ART['path-hnd'], bts: ICON_ART['path-bts'] };

export const CARD_W = 290;
const MAX_STICKERS = 6;

function Chip({ slot, filled, label, art, active }: { slot: SlotKey; filled: boolean; label: string; art?: number; active: boolean }) {
  const fx = useSetupFx();
  const dark = isDark();
  const stamp = fx?.fresh === slot ? fx.beat : 0;
  if (filled)
    return (
      <View key="filled" ref={fx?.slot(slot)} collapsable={false} style={{ maxWidth: '100%' }}>
        <Moves frames={{ scale: [2.3, 0.88, 1.07, 1], opacity: [0, 1, 1, 1] }} at={[0, 0.55, 0.75, 1]} duration={500} delay={FX.land} trigger={stamp}>
          <View style={{ height: 24, paddingLeft: art ? 4 : 9, paddingRight: 8, borderRadius: 12, backgroundColor: dark ? 'rgba(124,77,255,0.25)' : '#f1ecff', flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
            {art ? <Image source={art} contentFit="contain" style={{ width: 18, height: 18 }} /> : null}
            <T k="tag" size={11} lh={14} w="900" color={dark ? '#d9ccff' : '#3b1fa8'} numberOfLines={1} maxFontSizeMultiplier={1} style={{ flexShrink: 1, textTransform: 'none', letterSpacing: 0 }}>
              {label}
            </T>
          </View>
        </Moves>
      </View>
    );
  return (
    <View key="empty" ref={fx?.slot(slot)} collapsable={false}>
      <Moves frames={active ? { scale: [1, 1.06, 1] } : { scale: [1, 1] }} duration={1400} loop={active} ease="inOut">
        <View style={{ height: 24, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: active ? K.violet : dark ? '#4a4566' : '#cfc9e8', backgroundColor: active ? 'rgba(124,77,255,0.08)' : 'transparent', justifyContent: 'center' }}>
          <T k="tag" size={11} lh={14} w="800" color={active ? (dark ? '#c9b6ff' : '#5b2fd6') : dark ? '#9a94bd' : '#6f6a8c'} maxFontSizeMultiplier={1} style={{ textTransform: 'none', letterSpacing: 0 }}>
            {label}
          </T>
        </View>
      </Moves>
    </View>
  );
}

/**
 * The student's player card, filled from their answers so far (canvas board "Setup"). It swoops in, floats, thuds when an
 * answer lands, and each slot stamps in as it is filled; the slot the screen is asking about pulses. `subjects` and `name`
 * override the saved answers while a screen is still editing them.
 */
export function SetupCard({ active, subjects: liveSubjects, name = '', caret = false, status: statusOverride, still = false, footer }: { active?: SlotKey; subjects?: string[]; name?: string; caret?: boolean; status?: string; still?: boolean; footer?: ReactNode }) {
  const t = useT();
  const fx = useSetupFx();
  const dark = isDark();
  const s = useOnboardingStore();
  const path = resolveAcademicPath(s);
  const months = t('setup.months').split(',');

  const exam = s.family ? { label: s.family.toUpperCase(), art: FAMILY_ART[s.family] } : null;
  const spec = path && s.specialization ? getSpecialization(path, s.specialization) : undefined;
  const level =
    s.family === 'gce' && s.level
      ? { label: t(s.level === 'a' ? 'setup.level.a' : 'setup.level.o'), art: ICON_ART['icon-syllabus'] }
      : spec
        ? { label: spec.title, art: programmeArt(spec.id) ?? ICON_ART['icon-syllabus'] }
        : null;
  const date =
    s.examHorizon === 'undecided' ? { label: t('setup.card.dateLater') } : s.examHorizon && s.examYear ? { label: `${months[s.examMonth] ?? ''} ${s.examYear}`, art: ICON_ART['exam-countdown'] } : null;
  const year = s.family && s.family !== 'gce' && s.year ? yearGroups[s.family].years.find((y) => y.id === s.year)?.label : undefined;
  const status = statusOverride ?? (s.status ? t(`setup.status.${s.status}.short` as StringKey) : year) ?? t('setup.card.new');

  const ids = liveSubjects ?? s.subjects;
  const all = path ? getSubjectsForAcademicPath(path, s.specialization ?? undefined) : [];
  const stickers = ids.map((id) => all.find((x) => x.id === id)).filter((x) => x !== undefined);
  const head = s.family ? FAMILY_COLOUR[s.family] : BLANK_HEAD;
  const shown = name.trim();
  const said = [t('setup.card.title'), shown, exam?.label, level?.label, date?.label, stickers.length ? (stickers.length === 1 ? t('setup.subjects.one') : t('setup.subjects.many', { n: stickers.length })) : null].filter(Boolean).join(', ');

  const card = (
    <View accessible accessibilityLabel={said} style={{ width: CARD_W, borderRadius: 22, backgroundColor: dark ? '#221d3b' : '#ffffff', boxShadow: '0 16px 34px rgba(40,20,120,0.16)', overflow: 'hidden' }}>
      <View style={{ height: 34, backgroundColor: BLANK_HEAD, overflow: 'hidden' }}>
        {/* The exam's colour sweeps across the header when it is picked (and is simply there on later screens). */}
        <Moves key={head} frames={{ scaleX: [0, 1] }} duration={550} delay={FX.land - 70} trigger={fx?.fresh === 'exam' ? fx.beat : 0} origin="left" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, right: 0, backgroundColor: head }} />
        <View style={{ height: 34, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12 }}>
          <Image source={images.logo} contentFit="cover" style={{ width: 20, height: 20, borderRadius: 6 }} />
          <T k="tag" size={11} lh={14} w="900" color="#ffffff" maxFontSizeMultiplier={1} style={{ flex: 1, letterSpacing: 1.4 }}>
            {t('setup.card.title')}
          </T>
          <View ref={fx?.slot('status')} collapsable={false}>
            <Moves frames={{ scale: [2.3, 0.88, 1.07, 1], opacity: [0, 1, 1, 1] }} at={[0, 0.55, 0.75, 1]} duration={500} delay={FX.land} trigger={fx?.fresh === 'status' ? fx.beat : 0}>
              <T k="tag" size={11} lh={14} w="900" color="#ffffff" maxFontSizeMultiplier={1} numberOfLines={1} style={{ letterSpacing: 0.8, maxWidth: 110 }}>
                {status}
              </T>
            </Moves>
          </View>
        </View>
      </View>

      <View style={{ padding: 12, flexDirection: 'row', gap: 12 }}>
        <View ref={fx?.slot('avatar')} collapsable={false}>
          <Moves
            key={s.avatar ? 'filled' : 'empty'}
            frames={s.avatar ? { scale: [2.3, 0.88, 1.07, 1], opacity: [0, 1, 1, 1] } : active === 'avatar' ? { scale: [1, 1.06, 1] } : { scale: [1, 1] }}
            at={s.avatar ? [0, 0.55, 0.75, 1] : undefined}
            duration={s.avatar ? 500 : 1400}
            delay={s.avatar ? FX.land : 0}
            loop={!s.avatar && active === 'avatar'}
            ease={s.avatar ? 'out' : 'inOut'}
            trigger={s.avatar ? (fx?.fresh === 'avatar' ? fx.beat : 0) : undefined}
            style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              overflow: 'hidden',
              backgroundColor: dark ? '#2d2750' : '#f4f1fd',
              borderWidth: s.avatar ? 3 : 2,
              borderStyle: s.avatar ? 'solid' : 'dashed',
              borderColor: s.avatar ? '#ffffff' : active === 'avatar' ? K.violet : '#cfc9e8',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {s.avatar ? <Image source={avatarImage(s.avatar)} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <Ms name="person" size={28} color="#9a94bd" />}
          </Moves>
        </View>

        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <View ref={fx?.slot('name')} collapsable={false} style={{ height: 22, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' }}>
            {shown ? (
              <>
                {Array.from(name.replace(/^\s+/, '')).map((c, i) => (
                  <Moves key={i} frames={POP} duration={300}>
                    <T k="h3" size={18} lh={22} w="900" maxFontSizeMultiplier={1}>
                      {c === ' ' ? ' ' : c}
                    </T>
                  </Moves>
                ))}
                {caret ? <Moves frames={{ opacity: [1, 1, 0, 0] }} at={[0, 0.49, 0.5, 1]} duration={1000} loop ease="linear" style={{ width: 2, height: 18, marginLeft: 2, backgroundColor: K.violet }} /> : null}
              </>
            ) : (
              <>
                <Moves frames={active === 'name' ? { opacity: [1, 0.5, 1] } : { opacity: [1, 1] }} duration={1400} loop={active === 'name'} ease="inOut" style={{ height: 12, width: 92, borderRadius: 6, backgroundColor: dark ? '#3a3460' : '#ece8f7' }} />
                <T k="tag" size={11} lh={14} w="800" color="#6f6a8c" maxFontSizeMultiplier={1} style={{ marginLeft: 6, textTransform: 'none', letterSpacing: 0 }}>
                  {t('setup.card.name')}
                </T>
              </>
            )}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            <Chip slot="exam" filled={!!exam} label={exam?.label ?? t('setup.card.exam')} art={exam?.art} active={active === 'exam'} />
            <Chip slot="level" filled={!!level} label={level?.label ?? t(s.family && s.family !== 'gce' ? 'setup.card.programme' : 'setup.card.level')} art={level?.art} active={active === 'level'} />
            <Chip slot="date" filled={!!date} label={date?.label ?? t('setup.card.date')} art={date?.art} active={active === 'date'} />
          </View>

          <View ref={fx?.slot('subs')} collapsable={false} style={{ height: 26, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            {stickers.length ? (
              <>
                {stickers.slice(0, MAX_STICKERS).map((sub, i) => {
                  const art = subjectArt(sub.id);
                  const theme = subjectTheme(sub.key);
                  const last = i === Math.min(stickers.length, MAX_STICKERS) - 1;
                  return (
                    <Moves key={sub.id} frames={{ scale: [2.3, 0.88, 1.07, 1], opacity: [0, 1, 1, 1] }} at={[0, 0.55, 0.75, 1]} duration={500} delay={FX.land} trigger={last && fx?.fresh === 'subs' ? fx.beat : 0}>
                      <View style={{ width: 26, height: 26, borderRadius: 9, backgroundColor: dark ? '#2d2750' : '#f4f1fd', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                        {art ? <Image source={art} contentFit="contain" style={{ width: 24, height: 24 }} /> : <Ms name={sub.icon} size={16} color={theme.color} fill />}
                      </View>
                    </Moves>
                  );
                })}
                {stickers.length > MAX_STICKERS ? (
                  <T k="tag" size={11} lh={14} w="900" color="#6f6a8c" maxFontSizeMultiplier={1} style={{ marginLeft: 3 }}>
                    {`+${stickers.length - MAX_STICKERS}`}
                  </T>
                ) : null}
              </>
            ) : (
              <Chip slot="subs" filled={false} label={t('setup.card.subjects')} active={active === 'subs'} />
            )}
          </View>
        </View>
      </View>
      {footer}

      {/* A light sweeps over the card as it settles, and a white flash when a picture lands on it. */}
      <Moves frames={{ x: [-120, 360] }} duration={1100} delay={1150} pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: 80, backgroundColor: 'rgba(255,255,255,0.35)' }} />
      {fx?.fresh === 'avatar' ? (
        <Moves frames={{ opacity: [0, 0.95, 0] }} at={[0, 0.2, 1]} duration={500} delay={FX.land} trigger={fx.beat} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#ffffff', opacity: 0 }} />
      ) : null}
    </View>
  );

  if (still) return card;
  return (
    <Moves frames={{ rotateX: [58, -9, 3, 0], rotateY: [-24, 5, -2, 0], y: [-70, 4, 0, 0], scale: [0.8, 1.02, 1, 1], opacity: [0, 1, 1, 1] }} at={[0, 0.55, 0.78, 1]} perspective={800} duration={950} delay={200}>
      {/* Idle float: an up-and-down drift snapped to whole screen pixels. No tilt or scale at rest, both make iOS
          resample the card's text and it looks blurry. */}
      <Moves frames={{ y: [0, -5, 0] }} duration={3600} delay={1400} loop ease="inOut" snap>
        <Moves frames={{ y: [0, 6, -2, 0], rotate: [0, -1.4, 0.8, 0] }} at={[0, 0.3, 0.55, 1]} duration={500} delay={FX.land} trigger={fx?.beat ?? 0}>
          {card}
        </Moves>
      </Moves>
    </Moves>
  );
}
