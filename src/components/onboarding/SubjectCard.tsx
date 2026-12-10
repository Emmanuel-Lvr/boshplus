import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { subjectTheme, type Subject } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { Col, Ico, K, KPill, Row, T, kp } from '@/components/kit';
import { GameIcon } from '@/components/ui/GameIcon';
import { PopIn, Reveal } from '@/components/ui/motion';

/** A selectable subject tile, shared by onboarding and the change-path flow. */
export function SubjectCard({ subject, blurb, tag, selected, onToggle, index }: { subject: Subject; blurb: string; tag?: string; selected: boolean; onToggle: () => void; index?: number }) {
  const theme = subjectTheme(subject.key);
  const art = subjectArt(subject.id);
  const p = kp();
  const card = (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={subject.name} onPress={onToggle}>
      {({ pressed }) => (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            borderRadius: 20,
            borderWidth: 2,
            borderColor: selected ? K.blue : p.line,
            backgroundColor: selected ? p.tint : p.card,
            marginBottom: pressed ? 0 : 4,
            transform: [{ translateY: pressed ? 4 : 0 }],
            boxShadow: pressed ? undefined : `0 4px 0 0 ${selected ? K.blueEdge : p.line}`,
          }}
        >
          {art ? (
            <Image source={art} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
          ) : subject.glyph ? (
            <Ico bg={theme.color} fg="#ffffff">
              <T k="lbl" color="#ffffff" style={{ fontFamily: 'Menlo' }}>
                {subject.glyph}
              </T>
            </Ico>
          ) : (
            <Ico bg={theme.tint} fg={theme.color} icon={subject.icon} iconFill={false} />
          )}
          <Col f1 gap={2}>
            <Row gap={6} wrap>
              <T w="800" style={{ flexShrink: 1 }}>
                {subject.name}
              </T>
              {selected && tag ? <KPill fill="blue" label={tag} upper /> : null}
            </Row>
            <T k="sm" color={p.sub}>
              {subject.code ? `Code ${subject.code} · ` : ''}
              {blurb}
            </T>
          </Col>
          {selected ? (
            <PopIn>
              <GameIcon name="check_circle" size={24} />
            </PopIn>
          ) : (
            <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: p.field }} />
          )}
        </View>
      )}
    </Pressable>
  );
  return index === undefined ? card : <Reveal index={index}>{card}</Reveal>;
}
