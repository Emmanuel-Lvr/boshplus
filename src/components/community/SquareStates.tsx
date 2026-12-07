import { Image } from 'expo-image';
import { View } from 'react-native';

import { SUBJECT_ART } from '@/academic/subject-art';
import { images } from '@/assets';
import { Btn, T, kp } from '@/components/kit';
import { MascotImage } from '@/components/ollie/MascotImage';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { topicLook } from '@/community/topics';
import { useT } from '@/i18n';

import { TipRow, TopicArt } from './Square';

const card = () => ({ alignItems: 'center' as const, gap: 8, paddingVertical: 22, paddingHorizontal: 18, borderRadius: 24, backgroundColor: kp().card, boxShadow: `0 4px 0 0 ${kp().line}` });

/** Board 9, signed out: what Community is, and one way in. `again`: the login expired, so it says "Sign in again". */
export function SignedOutPanel({ onSignIn, again }: { onSignIn: () => void; again?: boolean }) {
  const t = useT();
  const p = kp();
  const rows: { art: ArtName; title: string; body: string }[] = [
    { art: 'alert-reply', title: t('sq.out1'), body: t('sq.out1b') },
    { art: 'alert-like', title: t('sq.out2'), body: t('sq.out2b') },
    { art: 'alert-league', title: t('sq.out3'), body: t('sq.out3b') },
  ];
  return (
    <View style={{ gap: 14 }}>
      <View style={{ alignItems: 'center', gap: 6, marginTop: 8 }}>
        <MascotImage source={images.friends} contentFit="contain" style={{ width: 230, height: 190 }} accessibilityLabel="Professor Ollie with two study friends" />
        <T w="900" size={26} lh={32} center accessibilityRole="header">
          {t('sq.outTitle')}
        </T>
        <T size={15} lh={22} color={p.sub} center>
          {t('sq.outBody')}
        </T>
      </View>
      <View style={{ padding: 14, gap: 12, borderRadius: 22, backgroundColor: p.card, boxShadow: `0 4px 0 0 ${p.line}` }}>
        {rows.map((r) => (
          <View key={r.art} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <ArtIcon name={r.art} size={36} />
            <View style={{ flex: 1 }}>
              <T w="900" size={15} lh={20}>
                {r.title}
              </T>
              <T size={13} lh={18} color={p.sub}>
                {r.body}
              </T>
            </View>
          </View>
        ))}
      </View>
      <Btn label={again ? t('community.signInAgain') : t('sq.signIn')} trailingIcon="arrow_forward" onPress={onSignIn} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <ArtIcon name="icon-safe" size={18} />
        <T size={13} lh={18} color={p.sub}>
          {t('sq.privacy')}
        </T>
      </View>
    </View>
  );
}

/** Board 12, no connection (or any other problem): Ollie with no signal, what to do, and Try again. */
export function OfflinePanel({ offline, message, onRetry }: { offline: boolean; message?: string; onRetry: () => void }) {
  const t = useT();
  const p = kp();
  return (
    <View style={{ gap: 12, marginTop: 12 }}>
      <View accessibilityRole="alert" style={card()}>
        <MascotImage source={offline ? images.offline : images.thinking} contentFit="contain" style={{ width: 160, height: 160 }} accessibilityLabel={offline ? 'Professor Ollie with no signal' : 'Professor Ollie thinking'} />
        <T w="900" size={22} lh={28} center>
          {offline ? t('sq.offlineTitle') : t('sq.problemTitle')}
        </T>
        <T size={15} lh={22} color={p.sub} center>
          {offline ? t('sq.offlineBody') : (message ?? '')}
        </T>
        <View style={{ alignSelf: 'stretch', marginTop: 6 }}>
          <Btn label={t('community.tryAgain')} icon="refresh" onPress={onRetry} />
        </View>
      </View>
      {offline ? (
        <TipRow image={SUBJECT_ART.mathematics}>
          <T size={13} lh={18} color={p.sub}>
            {t('sq.offlineTip')}
          </T>
        </TipRow>
      ) : null}
    </View>
  );
}

/** Board 10, a subject (or the whole square) with no questions yet: be the first, or ask Professor Ollie now. */
export function EmptyTopicPanel({ topic, onAsk, onTutor }: { topic: string | null; onAsk: () => void; onTutor: () => void }) {
  const t = useT();
  const p = kp();
  const subject = topic ? topicLook(topic).label : null;
  return (
    <View style={{ gap: 12, marginTop: 8 }}>
      <View style={card()}>
        <View>
          {topic ? <TopicArt topic={topic} size={110} /> : <ArtIcon name="icon-study-square" size={110} />}
          <ArtIcon name="ui-flag" size={46} style={{ position: 'absolute', right: -18, top: -6 }} />
        </View>
        <T w="900" size={22} lh={28} center accessibilityRole="header">
          {subject ? t('sq.emptyTopicTitle', { subject }) : t('sq.emptyAllTitle')}
        </T>
        <T size={15} lh={22} color={p.sub} center>
          {t('sq.emptyBody')}
        </T>
        <View style={{ alignSelf: 'stretch', marginTop: 6 }}>
          <Btn tone="gold" icon="edit_square" label={t('sq.askFirst')} onPress={onAsk} />
        </View>
      </View>
      <TipRow image={images.hint} style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18 }}>
        <T size={13} lh={18} color={p.sub} onPress={onTutor} accessibilityRole="link">
          {subject ? t('sq.tutorTip', { subject }) : t('sq.tutorTipAll')}
        </T>
      </TipRow>
    </View>
  );
}

/** A picture used as a plain decoration. */
export function Deco({ source, size }: { source: number; size: number }) {
  return <Image source={source} contentFit="contain" style={{ width: size, height: size }} accessibilityIgnoresInvertColors />;
}
