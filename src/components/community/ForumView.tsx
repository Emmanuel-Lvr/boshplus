import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { images } from '@/assets';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Ping } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { forumCta, forumFiltersFor, forumLive, getForumPosts, type ForumPost, type ForumTopic } from '@/data/community';
import { useAcademicPath } from '@/store/academic';
import { useProgress } from '@/store/user';
import { colors, glass, shadowMd, shadowSm } from '@/theme';

const SHADOW_XL = '0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)';

export function CommunitySwitch({ active, onChange }: { active: 'league' | 'forum'; onChange: (v: 'league' | 'forum') => void }) {
  return (
    <View className="flex-row gap-1 rounded-full bg-surface-container p-1">
      {(
        [
          ['league', 'trophy', 'Weekly League'],
          ['forum', 'forum', 'Student Forum'],
        ] as const
      ).map(([id, icon, label]) => {
        const on = active === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) haptic.select();
              onChange(id);
            }}
            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-full py-2"
            style={{ backgroundColor: on ? colors['surface-container-lowest'] : 'transparent', boxShadow: on ? shadowSm : undefined }}
          >
            <Icon name={icon} size={18} color={on ? colors.primary : colors['on-surface-variant']} />
            <Text variant="label-md" style={{ color: on ? colors.primary : colors['on-surface-variant'] }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function PostCard({ post }: { post: ForumPost }) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const likes = post.likes + (liked ? 1 : 0);

  return (
    <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
      <View className="flex-row items-start justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: post.avatarBg }}>
            <Text variant="headline-sm" style={{ color: post.avatarFg }}>
              {post.initials}
            </Text>
          </View>
          <View className="min-w-0 flex-1">
            <View className="flex-row flex-wrap items-center gap-1.5">
              <Text variant="label-md">{post.author}</Text>
              <View className="rounded bg-secondary-container px-1.5">
                <Text variant="label-sm" className="text-on-secondary-container">
                  Lv {post.level}
                </Text>
              </View>
              <Text variant="label-sm" weight="500" className="text-on-surface-variant" style={{ fontSize: 11, letterSpacing: 0 }}>
                • {post.ago}
              </Text>
            </View>
            <View className="mt-0.5 flex-row">
              <View className="flex-row items-center gap-1 rounded-full px-2 py-0.5" style={{ backgroundColor: post.topicBg }}>
                <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: post.topicDot }} />
                <Text variant="label-sm" style={{ color: post.topicFg }}>
                  {` ${post.topicLabel}`}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {post.status.kind === 'solved' ? (
          <View className="flex-row items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1">
            <Icon name="check_circle" size={14} color="#065f46" />
            <Text variant="label-sm" className="text-emerald-800">
              SOLVED
            </Text>
          </View>
        ) : post.status.kind === 'open' ? (
          <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2.5 py-1">
            <View className="h-2 w-2 rounded-full bg-primary-container" />
            <Text variant="label-sm" className="text-on-surface-variant">
              Open Discussion
            </Text>
          </View>
        ) : (
          <View className="flex-row items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-1">
            <Icon name="military_tech" size={13} color={colors['on-secondary-fixed']} />
            <Text variant="label-sm" className="text-on-secondary-fixed">
              {post.status.label}
            </Text>
          </View>
        )}
      </View>

      <View className="gap-1">
        <Text variant="headline-sm" style={{ lineHeight: 23 }}>
          {post.title}
        </Text>
        <Text variant="body-md" numberOfLines={post.clampBody ? 2 : undefined} className="text-on-surface-variant">
          {post.body.map((seg, i) =>
            seg.code ? (
              <Text key={i} variant="body-md" weight="800" className="text-primary" style={{ backgroundColor: colors['surface-container'] }}>
                {` ${seg.text} `}
              </Text>
            ) : (
              <Text key={i} variant="body-md" className="text-on-surface-variant">
                {seg.text}
              </Text>
            ),
          )}
        </Text>
      </View>

      {post.attachment ? (
        <View className="flex-row items-center gap-3 rounded-xl bg-surface-container p-3">
          <View className="h-16 w-20 overflow-hidden rounded-lg bg-surface-container-high">
            <Image source={images.forumDiagram} contentFit="cover" style={{ width: '100%', height: '100%' }} />
          </View>
          <View className="min-w-0 flex-1">
            <View className="flex-row items-center gap-1">
              <Icon name="attachment" size={14} color={colors.primary} />
              <Text variant="label-sm" numberOfLines={1} className="shrink uppercase text-primary" style={{ letterSpacing: 0.3 }}>
                {post.attachment.file}
              </Text>
            </View>
            <Text variant="body-sm" numberOfLines={1} className="mt-0.5 text-on-surface-variant">
              {post.attachment.caption}
            </Text>
          </View>
        </View>
      ) : null}

      {post.aiAnswer ? (
        <View className="gap-1.5 rounded-xl bg-tertiary-fixed/40 p-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <View className="flex-row items-center gap-1 rounded-full bg-tertiary px-2 py-0.5">
                <Icon name="smart_toy" size={12} color={colors['on-tertiary']} />
                <Text variant="label-sm" className="text-on-tertiary">
                  {' Ollie AI Tutor'}
                </Text>
              </View>
              <Text variant="label-sm" weight="700" className="text-tertiary">
                Verified Solution
              </Text>
            </View>
            <Text variant="label-sm" className="text-on-surface-variant">
              Top answer
            </Text>
          </View>
          <Text variant="body-sm" numberOfLines={2}>
            {post.aiAnswer.quote}
          </Text>
        </View>
      ) : null}

      {post.cheatSheet ? (
        <View className="flex-row items-center justify-between rounded-xl bg-surface-container-high p-3">
          <View className="min-w-0 flex-1 gap-0.5 pr-2">
            <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant">
              {post.cheatSheet.label}
            </Text>
            <Text variant="body-sm" weight="700" numberOfLines={1}>
              {post.cheatSheet.code}
            </Text>
          </View>
          <View className="flex-row" style={{ marginLeft: 8 }}>
            <View className="h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(24,60,230,0.3)' }}>
              <Text variant="label-sm" weight="700" className="text-primary" style={{ fontSize: 10, letterSpacing: 0 }}>
                A
              </Text>
            </View>
            <View className="h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: 'rgba(94,37,225,0.3)', marginLeft: -8 }}>
              <Text variant="label-sm" weight="700" className="text-tertiary" style={{ fontSize: 10, letterSpacing: 0 }}>
                B
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      {post.recommended ? (
        <View className="flex-row items-center gap-2 rounded-lg bg-surface-container px-3 py-2">
          <Icon name="verified" size={18} color={colors.secondary} />
          <Text variant="body-sm" className="flex-1 text-on-surface-variant">
            Recommended by{' '}
            <Text variant="body-sm" weight="800" className="text-on-surface-variant">
              {post.recommended.name}
            </Text>
            {post.recommended.rest}
          </Text>
        </View>
      ) : null}

      <View className="flex-row items-center justify-between pt-1">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: liked }}
          accessibilityLabel={`${likes} likes`}
          onPress={() => setLiked((v) => !v)}
          className="h-10 flex-row items-center gap-1.5 rounded-full px-3.5"
          style={{ backgroundColor: liked ? colors['primary-fixed'] : colors['surface-container-low'], boxShadow: shadowSm }}
        >
          <Icon name="thumb_up" size={18} color={colors.primary} />
          <Text variant="label-md" className="text-primary">
            {likes}
          </Text>
        </Pressable>
        <View className="flex-row items-center gap-2">
          <Pressable accessibilityRole="button" className="h-10 flex-row items-center gap-1.5 rounded-full px-3">
            <Icon name="chat_bubble_outline" size={18} color={colors['on-surface-variant']} />
            <Text variant="label-md" className="text-on-surface-variant">
              {post.replies} Replies
            </Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Bookmark post" onPress={() => setSaved((v) => !v)} className="h-10 w-10 items-center justify-center rounded-full">
            <Icon name={saved ? 'bookmark' : 'bookmark_border'} size={20} color={saved ? colors.primary : colors['on-surface-variant']} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Share discussion" className="h-10 w-10 items-center justify-center rounded-full">
            <Icon name="share" size={20} color={colors['on-surface-variant']} />
          </Pressable>
        </View>
      </View>
    </Surface>
  );
}

export function ForumView({ onSwitch }: { onSwitch: (v: 'league' | 'forum') => void }) {
  const { streak, level } = useProgress();
  const path = useAcademicPath();
  const [topic, setTopic] = useState<ForumTopic>('all');
  const [query, setQuery] = useState('');
  const filters = useMemo(() => forumFiltersFor(path), [path]);

  const posts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getForumPosts(path).filter(
      (p) =>
        (topic === 'all' || p.topics.includes(topic)) &&
        (!q || p.title.toLowerCase().includes(q) || p.body.some((b) => b.text.toLowerCase().includes(q))),
    );
  }, [path, topic, query]);

  return (
    <Screen
      header={<AppHeader streak={streak} level={level} />}
      bottomPad={96}
      belowHeader={
        <View className="gap-space-sm px-gutter pb-space-sm pt-space-xs" style={{ backgroundColor: glass(0.95), boxShadow: shadowSm }}>
          <CommunitySwitch active="forum" onChange={onSwitch} />

          <View className="justify-center">
            <View pointerEvents="none" className="absolute left-3.5 z-10">
              <Icon name="search" size={20} color={colors['on-surface-variant']} />
            </View>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search questions, exam past papers, study tips..."
              placeholderTextColor={colors['on-surface-variant']}
              returnKeyType="search"
              className="h-11 rounded-full bg-surface-container-low pl-10 pr-10 text-on-surface"
              style={{ fontFamily: 'NunitoSans_500Medium', fontSize: 13 }}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Filter" className="absolute right-2.5 h-7 w-7 items-center justify-center rounded-full">
              <Icon name="tune" size={18} color={colors['on-surface-variant']} />
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 2, gap: 8 }}>
            {filters.map((f) => {
              const on = topic === f.id;
              return (
                <Pressable
                  key={f.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    haptic.select();
                    setTopic(f.id);
                  }}
                  className="h-9 flex-row items-center gap-1.5 rounded-full"
                  style={{
                    paddingHorizontal: f.id === 'all' ? 16 : 14,
                    backgroundColor: on ? colors['primary-container'] : colors['surface-container-low'],
                    boxShadow: on ? shadowSm : undefined,
                  }}
                >
                  {f.dot ? <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: f.dot }} /> : null}
                  {f.icon ? <Icon name={f.icon} size={16} color={on ? colors['on-primary-container'] : (f.iconColor ?? colors['on-surface'])} /> : null}
                  <Text variant="label-md" style={{ color: on ? colors['on-primary-container'] : colors['on-surface'] }}>
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      }
      overlay={
        <View pointerEvents="box-none" className="items-end px-4 pb-4">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ask question or share notes"
            className="h-14 flex-row items-center gap-2.5 rounded-full bg-primary-container px-5"
            style={{ boxShadow: SHADOW_XL }}
          >
            <Icon name="edit_square" size={26} color={colors['on-primary']} />
            <Text variant="label-lg" className="tracking-wide text-on-primary">
              Ask Question
            </Text>
          </Pressable>
        </View>
      }
    >
      <View className="gap-space-md px-gutter pb-space-xl pt-space-sm">
        <View className="flex-row items-center justify-between rounded-xl bg-surface-container-low p-space-sm" style={{ boxShadow: shadowSm }}>
          <View className="flex-1 flex-row items-center gap-2.5">
            <View className="h-2.5 w-2.5 items-center justify-center">
              <Ping color="rgba(16,185,129,0.6)" style={{ position: 'absolute', width: 10, height: 10, borderRadius: 9999 }} />
              <View className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </View>
            <Text variant="body-sm" className="flex-1 text-on-surface-variant">
              <Text variant="label-md" className="text-on-surface">
                {forumLive.count}
              </Text>
              {forumLive.text}
            </Text>
          </View>
          <Pressable accessibilityRole="button" className="flex-row items-center gap-1">
            <Text variant="label-sm" className="uppercase tracking-wider text-primary">
              Join Audio Room
            </Text>
            <Icon name="chevron_right" size={14} color={colors.primary} />
          </Pressable>
        </View>

        {posts.map((p) => (
          <PostCard key={p.id} post={p} />
        ))}
        {posts.length === 0 ? (
          <View className="items-center rounded-xl bg-surface-container-low p-space-lg">
            <Text variant="body-md" className="text-center text-on-surface-variant">
              No discussions match yet. Be the first to ask!
            </Text>
          </View>
        ) : null}

        <View className="mt-space-xs items-center gap-2 rounded-xl bg-surface-container-low p-space-lg">
          <View className="mb-1 h-12 w-12 items-center justify-center rounded-full bg-surface-container">
            <Icon name="groups" size={28} color={colors.primary} />
          </View>
          <Text variant="headline-sm" className="text-center">
            {forumCta.title}
          </Text>
          <Text variant="body-sm" className="max-w-xs text-center text-on-surface-variant">
            {forumCta.body}
          </Text>
          <Pressable accessibilityRole="button" className="mt-2 h-10 items-center justify-center rounded-full bg-primary px-5" style={{ boxShadow: shadowMd }}>
            <Text variant="label-md" className="text-on-primary">
              Ask the Community
            </Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}
