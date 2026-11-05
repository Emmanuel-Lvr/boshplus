import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { pathInfo } from '@/academic/types';
import type { AcademicProfile } from '@/academic/types';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { Reveal } from '@/components/ui/motion';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { tutorChipsFor } from '@/data/tutor';
import { getSubject } from '@/academic/subjects';
import { useMistakesStore } from '@/store/mistakes';
import { useTopicPractice } from '@/store/topicPractice';
import { useUserStore, useStreak } from '@/store/user';
import { colors, subjects as subjectColors } from '@/theme';
import type { Chat } from '@/store/tutor';
import { ago, continueChat, daysToExam, greeting, mission, subjectCards } from '@/tutor/home';

const tint = (key: string) => (subjectColors as Record<string, { color: string; edge: string }>)[key]?.color ?? colors.primary;

/**
 * Professor Ollie's home, where an empty chat starts: a greeting, the student's level and exam countdown, today's
 * mission (from their own practice and mistakes), the chat to carry on, their subjects, and questions to start with for
 * the chosen subject. Everything comes from this phone's real history; sections with nothing true to show are left out.
 */
export function TutorHome({
  profile,
  language,
  chats,
  subject,
  listening,
  onAsk,
  onOpenChat,
  onPickSubject,
}: {
  profile: AcademicProfile;
  language: 'en' | 'fr';
  chats: Chat[];
  /** The subject chosen for the next chat (a subject id), if any. */
  subject: string | undefined;
  listening: boolean;
  onAsk: (prompt: string, subjectId?: string | null) => void;
  onOpenChat: (id: string) => void;
  onPickSubject: (id: string) => void;
}) {
  const name = useUserStore((s) => s.name);
  const streak = useStreak();
  const history = useTopicPractice((s) => s.history);
  const mistakeItems = useMistakesStore((s) => s.items);
  const [why, setWhy] = useState(false);
  const topics = useMemo(() => Object.values(history), [history]);
  const today = useMemo(() => mission(profile, topics, Object.values(mistakeItems)), [profile, topics, mistakeItems]);
  const resume = useMemo(() => continueChat(chats), [chats]);
  const cards = useMemo(() => subjectCards(profile, topics), [profile, topics]);
  const days = daysToExam(profile.examDate);
  const info = pathInfo(profile.path);
  const focus = subject ? getSubject(subject)?.name : undefined;
  const starters = tutorChipsFor(profile, language, focus);

  return (
    <View className="gap-space-md">
      <View className="flex-row items-center gap-3">
        <AnimatedOllie move={listening ? 'listening' : 'wave'} height={92} accessibilityLabel={listening ? undefined : 'Professor Ollie, your AI tutor'} />
        <View className="flex-1">
          <Text variant="headline-md" className="text-on-surface" accessibilityRole="header">
            {greeting(new Date().getHours(), name)}
          </Text>
          <Text variant="body-md" className="text-on-surface-variant">
            Ready to make progress today?
          </Text>
        </View>
      </View>

      <Reveal index={0}>
        <View className="gap-2 rounded-[22px] bg-hero p-4" style={{ boxShadow: `0 4px 0 0 ${colors['hero-edge']}` }}>
          <View className="flex-row items-center gap-2">
            <Text variant="label-md" weight="900" className="flex-1 tracking-widest" style={{ color: '#bbc3ff' }} numberOfLines={1}>
              {info.label.toUpperCase()} · {profile.subjects.length} SUBJECT{profile.subjects.length === 1 ? '' : 'S'}
            </Text>
            {streak > 0 ? (
              <View className="h-7 flex-row items-center gap-1 rounded-full px-2.5" style={{ backgroundColor: 'rgba(253,199,58,0.18)' }}>
                <Icon name="local_fire_department" size={16} color="#fdc73a" />
                <Text variant="label-md" weight="900" style={{ color: '#fdc73a' }}>
                  {streak}-day streak
                </Text>
              </View>
            ) : null}
          </View>
          {days !== null ? (
            <View className="flex-row items-end gap-2.5">
              <Text weight="900" style={{ fontSize: 40, lineHeight: 42, color: '#ffffff' }}>
                {days}
              </Text>
              <Text variant="body-md" weight="700" className="pb-1" style={{ color: '#dee0ff' }}>
                {days === 1 ? 'day' : 'days'} to your exam
              </Text>
            </View>
          ) : (
            <Text variant="body-md" style={{ color: '#dee0ff' }}>
              Add your exam date in your academic profile to see a countdown here.
            </Text>
          )}
        </View>
      </Reveal>

      {today ? (
        <Reveal index={1}>
          <View className="gap-2.5 rounded-[22px] bg-surface-container-lowest p-4" style={{ borderWidth: 2, borderColor: '#fdc73a' }}>
            <View className="flex-row items-center gap-2">
              <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: '#FFF1C9' }}>
                <Icon name="flag" size={22} color="#8a6200" />
              </View>
              <Text variant="label-md" weight="900" className="flex-1 tracking-widest" style={{ color: '#8a6200' }}>
                {today.source === 'start' ? 'A GOOD FIRST STEP' : "TODAY'S LEARNING MISSION"}
              </Text>
            </View>
            <Text variant="headline-sm" className="text-on-surface">
              {today.title}
            </Text>
            {why ? (
              <Text variant="body-md" className="text-on-surface-variant">
                {today.reason}
              </Text>
            ) : null}
            <View className="flex-row items-center gap-3">
              <View className="flex-1">
                <TactileButton label="Study this topic" leadingIcon="school" size="md" fullWidth onPress={() => onAsk(today.prompt, today.subjectId)} />
              </View>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: why }} onPress={() => setWhy((v) => !v)} className="h-11 justify-center">
                <Text variant="label-lg" weight="800" className="text-primary">
                  {why ? 'Hide' : 'Why this?'}
                </Text>
              </Pressable>
            </View>
          </View>
        </Reveal>
      ) : null}

      {resume ? (
        <Reveal index={2}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Continue: ${resume.title}`} onPress={() => onOpenChat(resume.id)} className="flex-row items-center gap-3 rounded-[20px] bg-surface-container px-3.5 py-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-primary-fixed">
              <Icon name={(resume.subject && getSubject(resume.subject)?.icon) || 'forum'} size={24} color={colors.primary} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="label-md" className="text-on-surface-variant" numberOfLines={1}>
                Continue{resume.subject ? ` · ${getSubject(resume.subject)?.name ?? ''}` : ''} · {ago(resume.updatedAt)}
              </Text>
              <Text variant="body-md" weight="900" className="text-on-surface" numberOfLines={1}>
                {resume.title || 'Your last chat'}
              </Text>
            </View>
            <Icon name="arrow_forward" size={22} color={colors.primary} />
          </Pressable>
        </Reveal>
      ) : null}

      {cards.length ? (
        <View className="gap-2">
          <Text variant="headline-sm" className="text-on-surface">
            Your subjects
          </Text>
          <View className="flex-row flex-wrap" style={{ marginHorizontal: -5 }}>
            {cards.map((c) => {
              const on = c.id === subject;
              return (
                <View key={c.id} style={{ width: '50%', padding: 5 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${c.name}${c.lastTopic ? `, last: ${c.lastTopic}` : ''}`}
                    onPress={() => onPickSubject(c.id)}
                    className="gap-1.5 rounded-[18px] bg-surface-container-lowest p-3"
                    style={{ borderWidth: on ? 2 : 1, borderColor: on ? tint(c.key) : colors['outline-variant'] }}
                  >
                    <Icon name={c.icon} size={24} color={tint(c.key)} />
                    <Text variant="body-md" weight="900" className="text-on-surface" numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={1}>
                      {c.lastTopic ? `Last: ${c.lastTopic}` : 'Not practised yet'}
                    </Text>
                    <View className="h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                      {c.progress !== null ? <View className="h-1.5 rounded-full" style={{ width: `${Math.round(c.progress * 100)}%`, backgroundColor: tint(c.key) }} /> : null}
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      <View className="gap-2">
        <Text variant="headline-sm" className="text-on-surface">
          {focus ? `Ask about ${focus}` : 'Ask Ollie'}
        </Text>
        {starters.map((s) => (
          <Pressable
            key={s.label}
            accessibilityRole="button"
            onPress={() => onAsk(s.prompt, subject ?? null)}
            className="min-h-11 flex-row items-center gap-2.5 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3 py-2.5"
          >
            <Icon name={s.icon} size={20} color={s.color} />
            <Text variant="body-md" weight="700" className="flex-1 text-on-surface">
              {s.prompt}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
