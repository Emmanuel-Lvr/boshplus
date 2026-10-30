import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { subjectTheme, type Subject } from '@/academic';
import { subjectArt } from '@/academic/subject-art';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { brand } from '@/theme';

/** A selectable subject tile, shared by onboarding and the change-path flow. */
export function SubjectCard({ subject, blurb, tag, selected, onToggle, index }: { subject: Subject; blurb: string; tag?: string; selected: boolean; onToggle: () => void; index?: number }) {
  const theme = subjectTheme(subject.key);
  const art = subjectArt(subject.id);
  const card = (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} accessibilityLabel={subject.name} onPress={onToggle}>
      {({ pressed }) => (
        <View
          className="flex-row items-center justify-between rounded-2xl p-3.5"
          style={{
            backgroundColor: selected ? theme.tint : `${theme.tint}66`,
            borderWidth: selected ? 3 : 2,
            borderColor: selected ? theme.color : brand.border,
            transform: [{ translateY: pressed ? 2 : 0 }],
            boxShadow: pressed ? undefined : `0 3px 0 ${selected ? theme.edge : brand.border}`,
          }}
        >
          <View className="flex-1 flex-row items-center gap-3.5">
            <View
              className="h-14 w-14 items-center justify-center rounded-xl"
              style={
                selected
                  ? { backgroundColor: art ? theme.tint : theme.color, borderWidth: art ? 2 : 0, borderColor: theme.color, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }
                  : { backgroundColor: theme.tint, borderWidth: 1, borderColor: `${theme.color}33`, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }
              }
            >
              {art ? (
                <Image source={art} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
              ) : subject.glyph ? (
                <Text variant="body-md" weight="900" style={{ fontFamily: 'Menlo', fontSize: subject.glyph.length > 3 ? 18 : 20, color: selected ? '#fff' : theme.color, letterSpacing: -1 }}>
                  {subject.glyph}
                </Text>
              ) : (
                <Icon name={subject.icon} size={24} color={selected ? '#ffffff' : theme.color} />
              )}
            </View>
            <View className="flex-1">
              <View className="flex-row items-center gap-1.5">
                <Text variant="body-lg" weight="800" className="shrink text-brand-ink" style={{ fontSize: 17, lineHeight: 22 }}>
                  {subject.name}
                </Text>
                {selected && tag ? (
                  <View className="rounded px-1.5 py-0.5" style={{ backgroundColor: theme.color }}>
                    <Text variant="label-sm" weight="900" className="uppercase text-white" style={{ fontSize: 10, letterSpacing: 0 }}>
                      {tag}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text variant="body-sm" weight="600" className="mt-0.5 text-brand-ink2" style={{ fontSize: 13 }}>
                {subject.code ? `Code ${subject.code} · ` : ''}
                {blurb}
              </Text>
            </View>
          </View>
          {selected ? (
            <PopIn>
              <View className="h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: theme.color }}>
                <Icon name="check" size={16} color="#ffffff" />
              </View>
            </PopIn>
          ) : (
            <View className="h-6 w-6 rounded-full bg-surface" style={{ borderWidth: 2, borderColor: brand.border }} />
          )}
        </View>
      )}
    </Pressable>
  );
  return index === undefined ? card : <Reveal index={index}>{card}</Reveal>;
}
