import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { answerInk } from '@/components/game/AnswerSheet';
import { AnswerTile } from '@/components/game/AnswerTile';
import { Col, Grid, Ms, Rise, Row, T, kp, usePressed } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, MATHS_FONT, Rich, SoftCard, TipCard } from '@/components/kit/SoftParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { PopIn } from '@/components/ui/motion';
import type { LessonBlock } from '@/content';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { isDark } from '@/theme';
import { Text } from '@/components/ui/Text';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

/** `**bold**` markup inside plain text. */
export function RichText({ text, className = '', style }: { text: string; className?: string; style?: object }) {
  const parts = text.split('**');
  return (
    <Text variant="body-md" className={className} style={[{ lineHeight: 24 }, style]}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <Text key={i} variant="body-md" weight="800" className="text-on-surface">
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

/** The same `**bold**` markup in the kit's text, at the lesson's reading size (17/26). */
const Para = ({ text, color }: { text: string; color?: string }) => <Rich k="blg" text={text} color={color ?? kp().text} />;

function Check({ block, label }: { block: Extract<LessonBlock, { type: 'check' }>; label?: string }) {
  const t = useT();
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const right = answered && picked === block.correct;
  const note = answerInk(right);
  // Short answers sit two by two; anything longer gets a row of its own.
  const short = block.options.length % 2 === 0 && block.options.every((o) => o.length <= 9);
  const tiles = block.options.map((opt, i) => (
    // After answering, always show the right answer so a wrong guess still teaches.
    <AnswerTile key={i} compact letter={LETTERS[i]} text={opt} state={!answered ? 'default' : i === block.correct ? 'correct' : i === picked ? 'incorrect' : 'default'} disabled={answered} onPress={() => setPicked(i)} />
  ));

  return (
    <SoftCard style={{ gap: 14 }}>
      <Row gap={10}>
        <ArtIcon name="quest-questions" size={36} />
        <Col f1 gap={2}>
          <Eyebrow>{label ? `${label} · ${t('ls.check')}` : t('ls.check')}</Eyebrow>
          <Rich k="h3" size={block.prompt.length > 90 ? 17 : 20} text={block.prompt} accessibilityRole="header" />
        </Col>
      </Row>
      {short ? (
        <Grid cols={2} gap={10}>
          {tiles}
        </Grid>
      ) : (
        <Col gap={10}>{tiles}</Col>
      )}
      {answered ? (
        <PopIn>
          <View accessibilityLiveRegion="polite" style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: note.bg }}>
            <Rich text={right ? block.right : block.wrong} w="700" color={note.ink} />
          </View>
        </PopIn>
      ) : null}
    </SoftCard>
  );
}

/** A numbered line of working. */
function Working({ n, text }: { n: number; text: string }) {
  return (
    <Row gap={12} top>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7c4dff' }}>
        <T k="lbl" w="900" size={14} lh={18} color="#ffffff" maxFontSizeMultiplier={1}>
          {n}
        </T>
      </View>
      <Rich text={text} size={16} lh={23} w="600" mathsColor={soft().ink} style={{ flex: 1, paddingTop: 2 }} />
    </Row>
  );
}

/** A block titled just "Worked example", or with the start of its own question, has no name worth repeating. */
const ownName = (block: Extract<LessonBlock, { type: 'example' }>): string | null => {
  const title = block.title?.trim();
  if (!title || /^worked example$|^exemple résolu$/i.test(title) || block.question.startsWith(title.slice(0, 40))) return null;
  return title;
};

/** A worked example. With `stepwise`, its working stays closed so the student can try first, and opens one line at a time. */
function Example({ block, label, stepwise }: { block: Extract<LessonBlock, { type: 'example' }>; label?: string; stepwise?: boolean }) {
  const t = useT();
  const p = kp();
  const [open, setOpen] = useState(stepwise ? 0 : block.steps.length);
  const [answered, setAnswered] = useState(!stepwise);
  const note = answerInk(true);
  const name = ownName(block);
  const last = open >= block.steps.length - 1;
  const { pressed, ...press } = usePressed();
  const more = () => {
    setOpen((n) => Math.min(block.steps.length, n + 1));
    // The last line of working brings the answer with it.
    if (last) setAnswered(true);
  };
  return (
    <SoftCard
      headStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 6 }}
      head={
        <>
          <Eyebrow color="#ffffff">{[label, name ? `${t('ls.example')}: ${name}` : t('ls.example')].filter(Boolean).join(' · ')}</Eyebrow>
          <Rich k="h2" size={block.question.length > 80 ? 18 : 22} text={block.question} color="#ffffff" accessibilityRole="header" />
        </>
      }
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 14 }}>
        {stepwise ? (
          <T k="sm" size={14} lh={20} w="700" color={p.sub}>
            {t(block.steps.length ? 'ls.tryFirst' : 'ls.tryAnswer')}
          </T>
        ) : null}
        {block.steps.slice(0, open).map((step, i) => (
          <Rise key={i}>
            <Working n={i + 1} text={step} />
          </Rise>
        ))}
        {answered ? (
          <PopIn>
            <Row gap={10} style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: note.bg }}>
              <ArtIcon name="ui-done" size={26} />
              <Rich text={t('ls.answer', { a: block.answer })} size={block.answer.length > 40 ? 15 : 18} w="900" color={note.ink} style={{ flex: 1 }} />
            </Row>
          </PopIn>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptic.tap();
              more();
            }}
            {...press}
            style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: '#a78bff', backgroundColor: soft().wash, opacity: pressed ? 0.7 : 1 }}
          >
            <T w="900" size={16} lh={20} color={soft().ink}>
              {block.steps.length ? t('ls.showStep', { n: open + 1 }) : t('ls.showAnswer')}
            </T>
            <Ms name="expand_more" color={soft().ink} />
          </Pressable>
        )}
      </View>
    </SoftCard>
  );
}

/** Rules or facts on a lilac panel: sums are centred, sentences read from the left. */
function Formula({ block }: { block: Extract<LessonBlock, { type: 'formula' }> }) {
  const s = soft();
  const sums = block.lines.every((l) => l.length <= 30);
  return (
    <View style={{ borderRadius: 16, backgroundColor: s.wash, paddingTop: 12, paddingBottom: 6, paddingHorizontal: 14, gap: 4 }}>
      <T k="tag" w="900" center={sums} color={s.ink} style={{ letterSpacing: 1.2 }}>
        {block.title}
      </T>
      {block.lines.map((line, i) => (
        <View key={i} style={{ paddingVertical: sums ? 4 : 8, borderTopWidth: i ? 1 : 0, borderColor: isDark() ? s.track : '#ddd3ff' }}>
          {sums ? (
            // The phone's own font, which draws every superscript (ᵐ, ⁿ, ⁺) at one size; the app font has only some of them.
            <T k="h3" size={18} lh={24} center style={{ fontFamily: MATHS_FONT, fontWeight: '700' }}>
              {line}
            </T>
          ) : (
            <Rich text={line} size={16} lh={23} w="700" />
          )}
        </View>
      ))}
    </View>
  );
}

export interface BlockProps {
  block: LessonBlock;
  /** "Step 2 of 6", for the cards that carry it themselves (a worked example, a quick check). */
  label?: string;
  /** Open a worked example one line at a time. */
  stepwise?: boolean;
  /** The block sits inside a card, so pictures are drawn that much narrower. */
  inCard?: boolean;
}

/** Renders one lesson block: reading text, a definition, a formula panel, a worked example, a takeaway or a check. */
export function Block({ block, label, stepwise, inCard }: BlockProps) {
  const t = useT();
  const p = kp();
  switch (block.type) {
    case 'text':
      return <Para text={block.text} />;

    case 'definition':
      return (
        <Col gap={6}>
          <Eyebrow>{`${t('ls.definition')} · ${block.term}`}</Eyebrow>
          <Para text={block.text} />
        </Col>
      );

    case 'formula':
      return <Formula block={block} />;

    case 'example':
      return <Example block={block} label={label} stepwise={stepwise} />;

    case 'takeaway':
      return <TipCard label={t('ls.takeaway')} text={block.text} />;

    case 'check':
      return <Check block={block} label={label} />;

    case 'heading':
      return (
        <T k="h2" accessibilityRole="header" style={{ marginTop: 6 }}>
          {block.text}
        </T>
      );

    case 'list':
      return (
        <Col gap={8}>
          <Eyebrow>{block.title}</Eyebrow>
          {block.items.map((item, i) => (
            <Row key={i} gap={10} top>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#7c4dff', marginTop: 10 }} />
              <View style={{ flex: 1 }}>
                <Para text={item} />
              </View>
            </Row>
          ))}
        </Col>
      );

    case 'table':
      return <Table block={block} />;

    case 'diagram':
      return <Diagram block={block} inCard={inCard} />;

    case 'figure':
      return <Figure block={block} inCard={inCard} />;

    case 'sources':
      return (
        <Col gap={6}>
          <T k="tag" color={p.sub}>
            {t('ls.sources')}
          </T>
          {block.items.map((item, i) => (
            <T key={i} k="sm" color={p.sub}>
              {item}
            </T>
          ))}
        </Col>
      );
  }
}

/** A table that scrolls sideways when it is wider than the phone, so no column is squeezed unreadable. */
function Table({ block }: { block: Extract<LessonBlock, { type: 'table' }> }) {
  const p = kp();
  const s = soft();
  const col = Math.max(110, Math.floor(320 / Math.max(block.columns.length, 1)));
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: 16, backgroundColor: s.wash }}>
      <Eyebrow>{block.title}</Eyebrow>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Col>
          <Row style={{ borderBottomWidth: 1.5, borderColor: p.line, paddingBottom: 6 }}>
            {block.columns.map((c, i) => (
              <T key={i} k="sm" w="900" style={{ width: col, paddingRight: 8 }}>
                {c}
              </T>
            ))}
          </Row>
          {block.rows.map((row, r) => (
            <Row key={r} top style={{ paddingVertical: 6, borderBottomWidth: r === block.rows.length - 1 ? 0 : 1, borderColor: p.line }}>
              {row.map((cell, i) => (
                <T key={i} k="sm" color={i === 0 ? p.text : p.sub} w={i === 0 ? '800' : undefined} style={{ width: col, paddingRight: 8 }}>
                  {cell}
                </T>
              ))}
            </Row>
          ))}
        </Col>
      </ScrollView>
    </View>
  );
}

/** A diagram BoshPlus drew, scaled to the card's width. It sits on white, so it reads the same in the dark theme. */
function Diagram({ block, inCard }: { block: Extract<LessonBlock, { type: 'diagram' }>; inCard?: boolean }) {
  const { width } = useWindowDimensions();
  const size = block.svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const ratio = size ? Number(size[2]) / Number(size[1]) : 0.75;
  const w = Math.min(width - (inCard ? 64 : 32), 520);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={block.title} style={{ alignItems: 'center' }}>
      <SvgXml xml={block.svg} width={w} height={w * ratio} />
    </View>
  );
}

/** An openly licensed picture with its caption and credit. Kept in the device's cache after the first view. */
function Figure({ block, inCard }: { block: Extract<LessonBlock, { type: 'figure' }>; inCard?: boolean }) {
  const p = kp();
  const { width } = useWindowDimensions();
  const w = Math.min(width - (inCard ? 64 : 32), 520);
  return (
    <Col gap={8}>
      <View style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#ffffff', alignItems: 'center' }}>
        <Image source={{ uri: block.uri }} cachePolicy="disk" contentFit="contain" style={{ width: w, height: (w * block.height) / Math.max(block.width, 1) }} accessibilityLabel={block.caption} />
      </View>
      <T k="sm">{block.caption}</T>
      <T k="lbl" color={p.sub}>
        {block.credit}
      </T>
    </Col>
  );
}
