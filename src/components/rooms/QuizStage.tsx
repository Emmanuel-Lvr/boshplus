import { View } from 'react-native';

import { K, KPill, Ms, Row, T, tint, type Tone } from '@/components/kit';
import { useT } from '@/i18n';
import type { StringKey } from '@/i18n/strings';
import type { Award, Team } from '@/rooms/quiz/rules';
import { useSettingsStore } from '@/store/settings';

/** Small pieces about results, shared by the room, the review of a game and the history. */

export function TeamDot({ team }: { team: Team }) {
  const t = useT();
  return <View accessible accessibilityLabel={team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: team === 'red' ? K.rose : K.blue }} />;
}

/** Red against blue: both scores, and who is ahead. */
export function TeamScores({ teams, winner }: { teams: Record<Team, { score: number; players: number }>; winner?: Team | null }) {
  const t = useT();
  return (
    <Row gap={8} style={{ alignItems: 'stretch' }}>
      {(['red', 'blue'] as const).map((team) => {
        const c = tint(team === 'red' ? 'rose' : 'blue');
        return (
          <View key={team} accessible accessibilityLabel={`${team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')}: ${teams[team].score}${winner === team ? `, ${t('qr.winner')}` : ''}`} style={{ flex: 1, alignItems: 'center', gap: 2, borderRadius: 16, padding: 12, backgroundColor: c.bg, borderWidth: winner === team ? 2 : 0, borderColor: team === 'red' ? K.rose : K.blue }}>
            <T k="tag" color={c.fg}>
              {team === 'red' ? t('qr.teamRed') : t('qr.teamBlue')}
            </T>
            <T k="num" color={c.fg}>
              {teams[team].score}
            </T>
            {winner === team ? <Ms name="crown" fill size={18} color={K.gold} /> : null}
          </View>
        );
      })}
    </Row>
  );
}

const AWARD_LOOK: Record<Award, { icon: string; tone: Tone }> = { speed_demon: { icon: 'bolt', tone: 'gold' }, brain_master: { icon: 'psychology', tone: 'violet' }, unstoppable: { icon: 'local_fire_department', tone: 'orange' }, sharp_shooter: { icon: 'target', tone: 'mint' }, most_improved: { icon: 'trending_up', tone: 'gold' } };

export function AwardChips({ awards }: { awards: Award[] }) {
  const t = useT();
  if (!awards.length) return null;
  return (
    <Row gap={6} wrap>
      {awards.map((a) => (
        <KPill key={a} lg tone={AWARD_LOOK[a].tone} icon={AWARD_LOOK[a].icon} label={t(`qr.award.${a}` as StringKey)} accessibilityLabel={`${t(`qr.award.${a}` as StringKey)}: ${t(`qr.awardWhy.${a}` as StringKey)}`} />
      ))}
    </Row>
  );
}

export function StatBox({ value, label, tone = 'grey' }: { value: string; label: string; tone?: Tone }) {
  const c = tint(tone);
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16, backgroundColor: c.bg }}>
      <T k="num" color={c.fg} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </T>
      <T k="tag" color={c.fg} center numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </T>
    </View>
  );
}

/** Seconds with one decimal: "7.4 s", or "7,4 s" in French. */
export const secondsText = (ms: number) => `${(Math.round(ms / 100) / 10).toFixed(1).replace('.', useSettingsStore.getState().language === 'fr' ? ',' : '.')} s`;
