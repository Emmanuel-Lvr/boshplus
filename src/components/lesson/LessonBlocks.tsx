import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Ans, Col, Ico, K, KCard, Ms, Note, Row, T, kp } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import type { LessonBlock } from '@/content';
import { useT } from '@/i18n';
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
function Para({ text, color }: { text: string; color?: string }) {
  const p = kp();
  return (
    <T k="blg" color={color ?? p.text}>
      {text.split('**').map((part, i) =>
        i % 2 === 1 ? (
          <T key={i} k="blg" w="900" color={color ?? p.text}>
            {part}
          </T>
        ) : (
          part
        ),
      )}
    </T>
  );
}

function Check({ block }: { block: Extract<LessonBlock, { type: 'check' }> }) {
  const t = useT();
  const p = kp();
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const right = answered && picked === block.correct;

  return (
    <KCard style={{ gap: 12 }}>
      <Row gap={8}>
        <ArtIcon name="quest-questions" size={36} />
        <T k="h3">{t('ls.check')}</T>
      </Row>
      <Para text={block.prompt} />
      <Col gap={8}>
        {block.options.map((opt, i) => {
          const isPicked = picked === i;
          const isRight = i === block.correct;
          // After answering, always show the right answer so a wrong guess still teaches.
          const state = !answered ? 'idle' : isRight ? 'ok' : isPicked ? 'no' : 'idle';
          return (
            <Ans key={i} k={LETTERS[i]} label={opt} state={state} disabled={answered} onPress={() => setPicked(i)} accessibilityLabel={t('ls.answerLetter', { l: LETTERS[i], opt })} right={answered && (isRight || isPicked) ? <Ms name={isRight ? 'check_circle' : 'cancel'} color={isRight ? K.mint : K.rose} fill /> : undefined} />
          );
        })}
      </Col>
      {answered ? (
        <Note icon={right ? 'verified' : 'error'} iconColor={right ? p.mintInk : p.roseInk} style={{ backgroundColor: right ? p.mintBg : p.roseBg }}>
          <T k="sm" color={right ? p.mintInk : p.roseInk}>
            {right ? block.right : block.wrong}
          </T>
        </Note>
      ) : null}
    </KCard>
  );
}


const FORMULA_FONT = Platform.select({ ios: 'System', default: 'sans-serif' });
/** Renders one lesson block (board "Lesson"): reading text, a definition, a formula card, a worked example, a takeaway or a check. */
export function Block({ block }: { block: LessonBlock }) {
  const t = useT();
  const p = kp();
  switch (block.type) {
    case 'text':
      return <Para text={block.text} />;

    case 'definition':
      return (
        <Col gap={8}>
          <T k="tag" color={p.primary}>
            {t('ls.definition')} · {block.term}
          </T>
          <Para text={block.text} />
        </Col>
      );

    case 'formula':
      return (
        <KCard style={{ alignItems: 'center', gap: 10 }}>
          <T k="tag" color={p.sub} center>
            {block.title}
          </T>
          {block.lines.map((line, i) => (
            // The phone's own font, which draws every superscript (ᵐ, ⁿ, ⁺) at one size; a monospace font gave each a full-width
            // slot ("a m"), and the app font has only some of them, so the rest came from another font at another size.
            <T key={i} k="h2" center style={{ fontFamily: FORMULA_FONT, fontWeight: '700' }}>
              {line}
            </T>
          ))}
        </KCard>
      );

    case 'example':
      return (
        <Col gap={10}>
          <T k="tag" color={p.primary}>
            {/* A block titled just "Worked example" would read "Worked example · Worked example". */}
            {!block.title || /^worked example$|^exemple résolu$/i.test(block.title.trim()) ? t('ls.example') : `${t('ls.example')} · ${block.title}`}
          </T>
          <Para text={block.question} />
          <Col gap={8}>
            {block.steps.map((step, i) => (
              <Row key={i} gap={12} top>
                <Ico size="sm" fill="blue" round>
                  <T k="lbl" color="#ffffff">
                    {i + 1}
                  </T>
                </Ico>
                {/* 7 pt down, so the first line sits level with the middle of the 36 pt number. */}
                <T k="b" color={p.sub} style={{ flex: 1, paddingTop: 7 }}>
                  {step}
                </T>
              </Row>
            ))}
          </Col>
          <Row gap={12} top>
            <Ico size="sm" fill="mint" round icon="check" iconSize={18} />
            <T k="b" w="800" color={p.mintInk} style={{ flex: 1, paddingTop: 7 }}>
              {t('ls.answer', { a: block.answer })}
            </T>
          </Row>
        </Col>
      );

    case 'takeaway':
      return (
        <Note icon="lightbulb" iconColor={p.goldInk} style={{ backgroundColor: p.goldBg }}>
          <T k="sm" color={p.goldInk}>
            <T k="sm" w="900" color={p.goldInk}>
              {t('ls.takeaway')}{' '}
            </T>
            {block.text.replace(/\*\*/g, '')}
          </T>
        </Note>
      );

    case 'check':
      return <Check block={block} />;

    case 'heading':
      return (
        <T k="h2" accessibilityRole="header" style={{ marginTop: 6 }}>
          {block.text}
        </T>
      );

    case 'list':
      return (
        <Col gap={8}>
          <T k="tag" color={p.primary}>
            {block.title}
          </T>
          {block.items.map((item, i) => (
            <Row key={i} gap={10} top>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p.primary, marginTop: 10 }} />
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
      return <Diagram block={block} />;

    case 'figure':
      return <Figure block={block} />;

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
  const col = Math.max(110, Math.floor(320 / Math.max(block.columns.length, 1)));
  return (
    <KCard style={{ gap: 10 }}>
      <T k="tag" color={p.sub}>
        {block.title}
      </T>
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
    </KCard>
  );
}

/** A diagram BoshPlus drew, scaled to the card's width. It sits on white, so it reads the same in the dark theme. */
function Diagram({ block }: { block: Extract<LessonBlock, { type: 'diagram' }> }) {
  const { width } = useWindowDimensions();
  const size = block.svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const ratio = size ? Number(size[2]) / Number(size[1]) : 0.75;
  const w = Math.min(width - 32, 520);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={block.title} style={{ alignItems: 'center' }}>
      <SvgXml xml={block.svg} width={w} height={w * ratio} />
    </View>
  );
}

/** An openly licensed picture with its caption and credit. Kept in the device's cache after the first view. */
function Figure({ block }: { block: Extract<LessonBlock, { type: 'figure' }> }) {
  const p = kp();
  const { width } = useWindowDimensions();
  const w = Math.min(width - 32, 520);
  return (
    <Col gap={8}>
      <View style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#ffffff' }}>
        <Image source={{ uri: block.uri }} cachePolicy="disk" contentFit="contain" style={{ width: w, height: (w * block.height) / Math.max(block.width, 1) }} accessibilityLabel={block.caption} />
      </View>
      <T k="sm">{block.caption}</T>
      <T k="lbl" color={p.sub}>
        {block.credit}
      </T>
    </Col>
  );
}
