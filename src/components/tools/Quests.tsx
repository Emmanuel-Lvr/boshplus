import { Pressable, View } from 'react-native';

import { Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { TickDot } from '@/components/library/Booklet';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { questCount, questTitle, type LabDay, type QuestDef, type QuestId } from '@/studytools/game/lab';

export const QUEST_ART: Record<QuestId, ArtName> = { trial: 'daily-trial', calc: 'calculator', element: 'periodic-table', convert: 'unit-converter', formula: 'formulas', balance: 'chem-balance', molar: 'chem-molar', plot: 'graph', solve: 'code' };

/** Today's three quests in one card: a picture, how far along, a tick when it is done. */
export function QuestCard({ day, quests, onOpen }: { day: LabDay; quests: readonly QuestDef[]; onOpen: (q: QuestDef) => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  return (
    <SoftCard style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
      {quests.map((q) => {
        const n = questCount(day, q);
        const done = n >= q.target;
        const title = questTitle(q, t);
        return (
          <Pressable
            key={q.id}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${t('tl.nOf', { n, total: q.target })}${done ? `, ${t('tl.lab.done')}` : ''}`}
            onPress={() => {
              haptic.tap();
              onOpen(q);
            }}
          >
            {({ pressed }) => (
              <Row gap={12} style={{ minHeight: 60, opacity: pressed ? 0.6 : 1 }}>
                <ArtIcon name={QUEST_ART[q.id]} size={42} />
                <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                  <T size={16} lh={21} w="900">
                    {title}
                  </T>
                  {done || q.target === 1 ? null : (
                    <View style={{ height: 8, borderRadius: 4, backgroundColor: s.track, overflow: 'hidden' }}>
                      <View style={{ width: `${(100 * n) / q.target}%`, height: 8, borderRadius: 4, backgroundColor: '#FFC93C' }} />
                    </View>
                  )}
                </View>
                {done ? (
                  <TickDot size={26} color="#11803c" ink="#ffffff" />
                ) : q.target === 1 ? (
                  <Ms name="chevron_right" size={24} color={s.ink} />
                ) : (
                  <T size={15} lh={20} w="900" color={p.sub}>
                    {t('tl.nOf', { n, total: q.target })}
                  </T>
                )}
              </Row>
            )}
          </Pressable>
        );
      })}
    </SoftCard>
  );
}
