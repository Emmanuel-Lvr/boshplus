import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { searchEverything } from '@/content/search';
import { thumbnailUrl } from '@/content/videos';
import { useT } from '@/i18n';
import { useAcademicPath } from '@/store/academic';
import { colors, FONT_SCALE_CAP, shadowSm } from '@/theme';

import { Image } from 'expo-image';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-2">
      <Text variant="label-sm" weight="800" className="px-1 uppercase tracking-wider text-on-surface-variant">
        {title}
      </Text>
      <View className="overflow-hidden rounded-2xl bg-surface-container-lowest" style={{ boxShadow: shadowSm }}>
        {children}
      </View>
    </View>
  );
}

function Row({ index, icon, title, detail, onPress, thumb }: { index: number; icon: string; title: string; detail?: string; onPress: () => void; thumb?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}. ${detail}` : title} onPress={onPress} className="flex-row items-center gap-3 px-4 py-3" style={index > 0 ? { borderTopWidth: 1, borderTopColor: `${colors['outline-variant']}66` } : undefined}>
      {thumb ? (
        <Image source={{ uri: thumb }} contentFit="cover" style={{ width: 64, height: 36, borderRadius: 8 }} accessibilityIgnoresInvertColors />
      ) : (
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary-fixed">
          <Icon name={icon} size={22} color={colors.primary} />
        </View>
      )}
      <View className="min-w-0 flex-1">
        <Text variant="label-lg" weight="800" numberOfLines={2}>
          {title}
        </Text>
        {detail ? (
          <Text variant="body-sm" numberOfLines={2} className="text-on-surface-variant">
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

/** One search box for lessons (by title or by what they teach), topics (units) and the videos that go with lessons. */
export default function SearchScreen() {
  const router = useRouter();
  const t = useT();
  const path = useAcademicPath();
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchEverything(query, path), [query, path]);
  const typed = query.trim().length > 0;
  const total = results.lessons.length + results.units.length + results.videos.length;
  const openLesson = (id: string) => router.push({ pathname: '/lesson', params: { id } });

  return (
    <Screen tabBar={false} headerPadding={8} header={<FlowHeader title={t('search.title')} />} bottomPad={32}>
      <View className="gap-space-md px-space-md pt-space-md">
        <View className="flex-row items-center gap-2 rounded-2xl bg-surface-container-lowest px-3" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <Icon name="search" size={20} color={colors.outline} />
          <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={query}
            onChangeText={setQuery}
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            maxLength={80}
            placeholder={t('search.placeholder')}
            placeholderTextColor={colors.outline}
            className="min-w-0 flex-1 py-3 text-on-surface"
            style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 15 }}
          />
          {typed ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('search.clear')} onPress={() => setQuery('')} hitSlop={8}>
              <Icon name="close" size={20} color={colors.outline} />
            </Pressable>
          ) : null}
        </View>

        {!typed ? (
          <Text variant="body-md" className="px-1 text-on-surface-variant">
            {t('search.hint')}
          </Text>
        ) : total === 0 ? (
          <Text variant="body-md" className="rounded-2xl bg-surface-container-low p-space-md text-on-surface-variant">
            {t('search.none', { q: query.trim() })}
          </Text>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" scrollEnabled={false} contentContainerStyle={{ gap: 16 }}>
            {results.lessons.length > 0 ? (
              <Group title={t('search.lessons')}>
                {results.lessons.map((h, i) => (
                  <Row key={h.ref.lesson.id} index={i} icon="menu_book" title={h.ref.lesson.title} detail={h.snippet ?? `${h.ref.course.subject} · ${h.ref.unit.title}`} onPress={() => openLesson(h.ref.lesson.id)} />
                ))}
              </Group>
            ) : null}
            {results.units.length > 0 ? (
              <Group title={t('search.topics')}>
                {results.units.map((u, i) => (
                  <Row key={u.unitId} index={i} icon="category" title={u.title} detail={`${u.courseSubject} · ${t('search.lessonsCount', { n: u.lessonCount })}`} onPress={() => router.push({ pathname: '/learn', params: { unit: u.unitId } } as never)} />
                ))}
              </Group>
            ) : null}
            {results.videos.length > 0 ? (
              <Group title={t('search.videos')}>
                {results.videos.map((v, i) => (
                  <Row key={`${v.lesson.lesson.id}-${v.youtubeId}`} index={i} icon="smart_display" thumb={thumbnailUrl(v.youtubeId)} title={v.title} detail={t('search.watch', { lesson: v.lesson.lesson.title })} onPress={() => openLesson(v.lesson.lesson.id)} />
                ))}
              </Group>
            ) : null}
          </ScrollView>
        )}
      </View>
    </Screen>
  );
}
