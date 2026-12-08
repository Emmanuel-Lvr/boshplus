import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { subjectArt } from '@/academic/subject-art';
import { Bar, Col, Ico, KCard, KPill, Ms, Row, RowI, T, kp } from '@/components/kit';
import { useT } from '@/i18n';
import { bandFor, splitTitle, type TopicRecord } from '@/lib/topic-practice';

/** The ink for a score: green when it was great, brand when good, a calm neutral otherwise (never a red mark on a topic row). */
export const bandColor = (score: number, total: number) => {
  const p = kp();
  const b = bandFor(score, total);
  return b === 'great' ? p.mintInk : b === 'good' ? p.primary : p.sub;
};

const BAND_BAR = { great: 'mint', good: 'gold', keep: 'rose' } as const;
const BAND_KEY = { great: 'practiceNext.strong', good: 'practiceNext.getting', keep: 'practiceNext.weak' } as const;

/** A topic in "All topics" (board "Topic Practice"): its name, how strong the student is in it, a thin bar, and an arrow. */
export function TopicRow({ title, hint, record, last, onPress }: { title: string; hint?: string; record?: TopicRecord; last?: boolean; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const { area, name } = splitTitle(title);
  const band = record ? bandFor(record.best, record.total) : null;
  const status = band ? t(BAND_KEY[band]) : t('practice.new');
  return (
    <RowI last={last} onPress={onPress} accessibilityLabel={record ? `${title}. ${t('practice.best', { score: `${record.best}/${record.total}` })}. ${status}` : `${title}. ${status}`}>
      <Col gap={6} f1>
        {area ? (
          <T k="tag" color={p.sub} numberOfLines={1}>
            {area}
          </T>
        ) : null}
        <Row between gap={8}>
          <T w="800" numberOfLines={2} style={{ flex: 1 }}>
            {name}
          </T>
          <T k="tag" color={band === 'great' ? p.mintInk : band === 'good' ? p.goldInk : band === 'keep' ? p.roseInk : p.mute}>
            {status}
          </T>
        </Row>
        {hint ? (
          <T k="sm" color={p.sub} numberOfLines={2}>
            {hint}
          </T>
        ) : null}
        <Bar thin tone={band ? BAND_BAR[band] : 'blue'} value={record ? Math.round((record.best / Math.max(1, record.total)) * 100) : 0} />
      </Col>
      <Ms name="chevron_right" color={p.mute} />
    </RowI>
  );
}

/** A topic to carry on with (or a topic the student typed): a card with an icon, the name, what it covers and the last score. */
export function TopicCard({ title, hint, record, icon = 'play_arrow', subjectId, onPress }: { title: string; hint?: string; record?: TopicRecord; icon?: string; /** Shows the subject's picture instead of the icon. */ subjectId?: string; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const { area, name } = splitTitle(title);
  return (
    <KCard sel onPress={onPress} accessibilityLabel={record ? `${title}. ${t('practice.best', { score: `${record.best}/${record.total}` })}` : title}>
      <Row gap={12}>
        {subjectId && subjectArt(subjectId) ? <Image source={subjectArt(subjectId)} contentFit="contain" style={{ width: 44, height: 44 }} accessible={false} /> : <Ico fill="blue" icon={icon} iconFill={false} />}
        <Col f1>
          <T w="800" numberOfLines={2}>
            {name}
          </T>
          <T k="sm" color={p.sub} numberOfLines={2}>
            {[area, hint, record ? t('practice.best', { score: `${record.best}/${record.total}` }) : null].filter(Boolean).join(' · ')}
          </T>
        </Col>
        {record ? <KPill tone={bandFor(record.best, record.total) === 'keep' ? 'grey' : 'mint'} label={`${record.best}/${record.total}`} /> : <KPill label={t('practice.new')} />}
      </Row>
    </KCard>
  );
}

/** A small fact about a set ("5 questions"), shown as a pill under the title. */
export function FactChip({ icon, label, tone }: { icon: string; label: string; tone?: 'blue' | 'mint' | 'grey' | 'gold' }) {
  return <KPill tone={tone ?? 'grey'} icon={icon} iconFill={false} label={label} upper />;
}

/** One segment a question: grey ahead, blue now, green or rose once answered. */
export function QuestionDots({ total, current, results }: { total: number; current: number; results: boolean[] }) {
  const t = useT();
  const p = kp();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('practice.question', { n: current + 1, total })} accessibilityValue={{ min: 0, max: total, now: results.length }} style={{ flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: total }, (_, i) => {
        const answered = i < results.length;
        const color = answered ? (results[i] ? '#22C55E' : '#FF4D6D') : i === current ? '#FFC93C' : p.track;
        return <View key={i} style={{ flex: 1, height: 8, borderRadius: 999, backgroundColor: color }} />;
      })}
    </View>
  );
}

function Step({ icon, label, active }: { icon: string; label: string; active: boolean }) {
  const p = kp();
  return (
    <Row gap={12} style={{ opacity: active ? 1 : 0.4 }}>
      <Ms name={icon} color={active ? p.primary : p.mute} />
      <T k="b" w={active ? '800' : '600'} color={active ? p.text : p.sub} style={{ flex: 1 }}>
        {label}
      </T>
    </Row>
  );
}

/** Two honest steps while the set is made: the questions are written, then every answer is solved again. The second shows once the first has had time. */
export function LoadingSteps() {
  const t = useT();
  const [second, setSecond] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSecond(true), 5000);
    return () => clearTimeout(id);
  }, []);
  return (
    <KCard flat style={{ alignSelf: 'stretch', gap: 12 }}>
      <Step icon="edit_note" label={t('practice.step1')} active />
      <Step icon="fact_check" label={t('practice.step2')} active={second} />
    </KCard>
  );
}

/** One answered question in the results (board "Topic Results"): a tick or a cross, the prompt; tapping opens the right answer and why. */
export function AnswerReview({ index, prompt, right, chosen, correct, explanation, defaultOpen = false, last }: { index: number; prompt: string; right: boolean; chosen: string | null; correct: string; explanation: string; defaultOpen?: boolean; last?: boolean }) {
  const t = useT();
  const p = kp();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={{ borderBottomWidth: last ? 0 : 1.5, borderBottomColor: p.line }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${index + 1}. ${right ? t('practice.correct') : t('practice.wrong')}. ${prompt}`} onPress={() => setOpen((o) => !o)} style={{ padding: 14, gap: 8 }}>
        <Row gap={12} top>
          <Ico size="sm" round tone={right ? 'mint' : 'rose'} icon={right ? 'check' : 'close'} />
          <Col f1 gap={2}>
            <T w="800" numberOfLines={open ? undefined : 2}>
              {prompt}
            </T>
            {!right && !open ? (
              <T k="sm" color={p.mintInk} w="800" numberOfLines={1}>
                {t('practice.rightIs', { answer: correct })}
              </T>
            ) : null}
          </Col>
          <Ms name={open ? 'expand_less' : 'expand_more'} color={p.mute} />
        </Row>
        {open ? (
          <View style={{ gap: 6, paddingLeft: 48 }}>
            {!right ? (
              <T k="sm" color={p.roseInk}>
                {chosen ? t('practice.youChose', { answer: chosen }) : t('practice.skipped')}
              </T>
            ) : null}
            <T k="sm" w="800" color={p.mintInk}>
              {t('practice.rightIs', { answer: correct })}
            </T>
            <T k="sm" color={p.sub} style={{ lineHeight: 20 }}>
              {explanation}
            </T>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}
