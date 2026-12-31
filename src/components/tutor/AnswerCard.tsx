import { Image } from 'expo-image';
import { useEffect, useMemo, useRef } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';

import { images } from '@/assets';
import { Col, Ms, Row, T } from '@/components/kit';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { SwapIn } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { plainMaths } from '@/lib/maths-text';
import { answerAsText, repairLesson } from '@/lib/tutor-blocks';
import type { ChatMessage } from '@/store/tutor';
import { blockWords } from '@/tutor/words';

import { LessonBody, LessonMap, planTargets, planTicks, type BlockHandlers, type LessonLevel } from './blocks/LessonBlocks';
import { OllieRow } from './OllieRow';
import { quiet } from './quiet';
import { IconButton, ReplyActions } from './ReplyActions';
import { TutorButton } from './TutorButtons';

export type AnswerAction = 'up' | 'down' | 'again' | 'save' | 'continue' | 'restart';

const LEVELS: { id: LessonLevel; art: ArtName }[] = [
  { id: 'simpler', art: 'level-easy' },
  { id: 'standard', art: 'level-medium' },
  { id: 'challenge', art: 'level-boss' },
];

/** The pictures beside Ollie's suggested next questions, in turn. */
const ASK_ART: ArtName[] = ['ask-breakdown', 'ask-similar', 'ask-practise', 'exam-practice'];

/**
 * One of Ollie's finished answers. A lesson opens with its map (tap a part to jump to it), then the text with its blocks
 * drawn in place. Under it: Listen, Copy, Helpful, Not helpful, Again, Save card; on the newest lesson the level switch
 * that writes it again simpler or harder; on the newest answer the questions Ollie suggests next. A stopped answer
 * keeps what arrived and offers to finish it.
 */
export function AnswerCard({
  message,
  latest,
  saving,
  saved,
  onAction,
  onAsk,
  handlers,
  level = 'standard',
  onLevel,
  onJump,
  onMapLayout,
  onJumper,
}: {
  message: ChatMessage;
  latest: boolean;
  saving: boolean;
  saved: boolean;
  onAction: (action: AnswerAction) => void;
  onAsk: (prompt: string) => void;
  /** What the lesson blocks do when the student uses them (quiz answered, cards saved, Ask about this). */
  handlers?: BlockHandlers;
  /** The level this chat is taught at. */
  level?: LessonLevel;
  /** Write this lesson again at another level (only offered on the newest lesson). */
  onLevel?: (level: LessonLevel) => void;
  /** Scroll the chat so a point this many points below the top of this card is in view. */
  onJump?: (y: number) => void;
  /** Where the lesson map sits in this card, so the screen can pin a copy of it while the lesson is read. */
  onMapLayout?: (y: number, height: number) => void;
  /** Gives the screen this card's jump (plan line → where its part is, below the card's top), for the pinned map. */
  onJumper?: (jump: (i: number) => number | undefined) => void;
}) {
  const q = quiet();
  const t = useT();
  const plan = message.blocks?.length ? message.plan : undefined;
  // Old answers can hold a block the app could not read when they were saved: read it now.
  const shown = useMemo(() => repairLesson(message.text, message.blocks), [message.text, message.blocks]);
  const cardY = useRef(0);
  const bodyY = useRef(0);
  const parts = useRef<Record<number, number>>({});
  const targets = plan ? planTargets(plan, shown.text, shown.blocks ?? []) : [];
  const ticks = plan ? planTicks(plan, message.blocks?.length ?? 0, !message.stopped) : [];
  const kept = ticks.filter(Boolean).length;

  const where = (i: number) => {
    const part = targets[i];
    const y = part >= 0 ? parts.current[part] : undefined;
    return y === undefined ? undefined : cardY.current + bodyY.current + y;
  };
  const jump = (i: number) => {
    const y = where(i);
    if (y !== undefined) onJump?.(y);
  };
  useEffect(() => {
    onJumper?.(where);
  });

  return (
    <View style={{ minWidth: 0, flexShrink: 1, gap: 10 }}>
      <OllieRow />
      {plan ? (
        <View onLayout={(e: LayoutChangeEvent) => onMapLayout?.(e.nativeEvent.layout.y, e.nativeEvent.layout.height)}>
          <LessonMap plan={plan} blocks={message.blocks?.length ?? 0} final={!message.stopped} stopped={message.stopped} level={level} onJump={onJump ? jump : undefined} />
        </View>
      ) : null}
      <View
        onLayout={(e: LayoutChangeEvent) => {
          cardY.current = e.nativeEvent.layout.y;
        }}
      >
        <View style={{ paddingHorizontal: 2 }}>
          <View
            onLayout={(e: LayoutChangeEvent) => {
              bodyY.current = e.nativeEvent.layout.y;
            }}
          >
            <LessonBody
              text={shown.text}
              blocks={shown.blocks}
              blockState={message.blockState}
              handlers={handlers}
              final
              onPartY={(i, y) => {
                parts.current[i] = y;
              }}
            />
          </View>
        </View>
      </View>

      {latest && plan && !message.stopped && ticks.length > 0 && ticks.every(Boolean) ? (
        <SwapIn>
          <View accessibilityRole="summary" accessibilityLabel={t('tc.an.doneA11y', { n: plan.length })} style={{ alignItems: 'center', gap: 4, paddingVertical: 14, borderRadius: 22, backgroundColor: q.accentSoft }}>
            <Image source={images.celebrate} contentFit="contain" style={{ width: 110, height: 110 }} accessibilityIgnoresInvertColors />
            <T w="900" size={20} lh={26} color={q.text}>
              {t('tc.an.done')}
            </T>
            <Row gap={6}>
              <ArtIcon name="stage-completed" size={22} />
              <T k="sm" w="700" color={q.accentInk}>{t('tc.an.parts', { n: plan.length })}</T>
            </Row>
          </View>
        </SwapIn>
      ) : null}

      {message.stopped ? (
        <View style={{ gap: 12, padding: 14, borderRadius: 18, backgroundColor: q.field }} accessibilityLabel={plan ? t('tc.an.stoppedParts', { k: kept, n: plan.length }) : t('tc.an.stoppedA11y')}>
          <Row gap={10}>
            <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: q.ink }}>
              <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: q.onInk }} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T w="800" size={15} color={q.text}>
                {t('tc.an.stopped')}
              </T>
              {plan ? (
                <T k="sm" color={q.sub}>
                  {t('tc.an.kept', { k: kept, n: plan.length })}
                </T>
              ) : null}
            </View>
          </Row>
          {latest ? (
            <Row gap={8}>
              <TutorButton main small flex label={t('tc.an.finish')} icon="play_arrow" onPress={() => onAction('continue')} />
              <TutorButton small flex label={t('tc.an.restart')} icon="restart_alt" onPress={() => onAction('restart')} />
            </Row>
          ) : null}
        </View>
      ) : null}

      <ReplyActions
        text={answerAsText(shown.text, shown.blocks, blockWords(t))}
        extra={
          <>
            <IconButton icon="thumb_up" label={message.rating === 'up' ? t('tc.an.helpfulOn') : t('tc.an.helpful')} active={message.rating === 'up'} tint={q.good} onPress={() => onAction('up')} />
            <IconButton icon="thumb_down" label={message.rating === 'down' ? t('tc.an.notHelpfulOn') : t('tc.an.notHelpful')} active={message.rating === 'down'} onPress={() => onAction('down')} />
            {latest ? <IconButton icon="refresh" label={t('tc.an.again')} onPress={() => onAction('again')} /> : null}
            <IconButton icon={saved ? 'task_alt' : 'style'} label={saved ? t('tc.an.saved') : saving ? t('tc.an.saving') : t('tc.an.save')} active={saved} busy={saving} tint={q.good} onPress={() => (saving || saved ? undefined : onAction('save'))} />
          </>
        }
      />

      {latest && plan && !message.stopped && onLevel ? (
        <Col gap={8}>
          <T k="sm" w="700" color={q.sub}>
            {t('tc.lv.ask')}
          </T>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', padding: 4, borderRadius: 16, backgroundColor: q.field }}>
            {LEVELS.map((l) => {
              const on = l.id === level;
              return (
                <Pressable
                  key={l.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={t(on ? 'tc.lv.is' : 'tc.lv.again', { level: t(`tc.lv.${l.id}`) })}
                  onPress={() => {
                    if (on) return;
                    haptic.select();
                    onLevel(l.id);
                  }}
                  style={{ flex: 1, height: 40, borderRadius: 12, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? q.page : 'transparent', boxShadow: on ? '0 1px 3px rgba(20,20,43,0.10)' : undefined }}
                >
                  <ArtIcon name={l.art} size={22} style={on ? undefined : { opacity: 0.7 }} />
                  <T k="sm" w={on ? '800' : '600'} color={on ? q.accentInk : q.sub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {t(`tc.lv.${l.id}`)}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Col>
      ) : null}

      {latest && !message.stopped && message.followUps?.length ? (
        <SwapIn>
          <Col gap={0}>
            <T k="tag" color={q.sub} style={{ marginBottom: 2 }}>
              {t('tc.an.next')}
            </T>
            {message.followUps.slice(0, 3).map((f, i) => (
              <Pressable
                key={f}
                accessibilityRole="button"
                accessibilityLabel={t('tc.an.ask', { question: plainMaths(f) })}
                onPress={() => {
                  haptic.tap();
                  onAsk(f);
                }}
                style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 2, borderTopWidth: i === 0 ? 0 : 1.5, borderColor: q.line }}
              >
                <ArtIcon name={ASK_ART[i % ASK_ART.length]} size={30} />
                <T k="sm" w="600" lh={19} color={q.text} style={{ flex: 1 }}>
                  {plainMaths(f)}
                </T>
                <Ms name="north_east" size={18} color={q.mute} />
              </Pressable>
            ))}
          </Col>
        </SwapIn>
      ) : null}
    </View>
  );
}
