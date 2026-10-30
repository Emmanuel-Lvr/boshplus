import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Screen } from '@/components/layout/Screen';
import { BackBar } from '@/components/community/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { communityApi, messageOf } from '@/community/api';
import { useForumSignal } from '@/community/signal';
import { topicChoices } from '@/community/topics';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useT, type StringKey } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { offerPushAfterAsking } from '@/push';
import { useAcademicPath, useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { colors, FONT_SCALE_CAP, glass } from '@/theme';

const TITLE_MIN = 5;
const TITLE_MAX = 140;
const BODY_MAX = 2000;

const RULES: StringKey[] = ['ask.rule1', 'ask.rule2', 'ask.rule3'];

const INPUT_FONT = { fontFamily: 'NunitoSans_500Medium', fontSize: 15, lineHeight: 21 } as const;

export default function AskScreen() {
  const router = useRouter();
  const t = useT();
  const path = useAcademicPath();
  const mine = useAcademicStore((s) => s.profile?.subjects);
  const name = useUserStore((s) => s.name);
  const keyboard = useKeyboardHeight();
  const bump = useForumSignal((s) => s.bump);

  const topics = useMemo(() => topicChoices(path, mine), [path, mine]);
  // The student's own first subject is the likeliest topic; otherwise "General".
  const [topic, setTopic] = useState(() => (mine?.length ? (topics.find((t) => mine.includes(t.id))?.id ?? 'general') : 'general'));
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; blocked: boolean } | null>(null);

  const canPost = title.trim().length >= TITLE_MIN && !busy;

  async function submit() {
    if (!canPost) return;
    // The safety check reads the post with an AI, so the student has to have agreed to that.
    if (!(await ensureAiConsent())) {
      setProblem({ message: t('ask.consent'), blocked: false });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const post = await communityApi.ask({ path, topic, title: title.trim(), body: body.trim(), name });
      bump();
      // They are waiting for an answer: now is the moment to offer phone alerts (shown once, and never when alerts are off).
      void offerPushAfterAsking();
      router.replace({ pathname: '/discussion', params: { id: post.id } });
    } catch (e) {
      setProblem({ message: messageOf(e), blocked: !!(e as { blocked?: boolean } | null)?.blocked });
      setBusy(false);
    }
  }

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<BackBar title={t('ask.title')} />}
      footerOffset={keyboard}
      footerBlur
      footerBackground={glass(0.85)}
      footer={
        <View className="px-space-md pb-3 pt-3">
          <TactileButton label={busy ? t('ask.checking') : t('ask.post')} disabled={!canPost} onPress={() => void submit()} trailingIcon={busy ? undefined : 'send'} />
        </View>
      }
    >
      <View className="gap-space-md px-gutter pb-space-md pt-space-md">
        <View className="gap-2">
          <Text variant="label-md" className="text-on-surface-variant">
            {t('ask.topic')}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {topics.map((t) => {
              const on = topic === t.id;
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setTopic(t.id)}
                  className="h-9 justify-center rounded-full px-3.5"
                  style={{ backgroundColor: on ? colors['primary-container'] : colors['surface-container-low'] }}
                >
                  <Text variant="label-md" style={{ color: on ? colors['on-primary-container'] : colors['on-surface'] }}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="gap-2">
          <View className="flex-row items-end justify-between">
            <Text variant="label-md" className="text-on-surface-variant">
              {t('ask.question')}
            </Text>
            <Text variant="label-sm" className="text-outline">
              {title.length}/{TITLE_MAX}
            </Text>
          </View>
          <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              setProblem(null);
            }}
            maxLength={TITLE_MAX}
            multiline
            editable={!busy}
            placeholder={t('ask.questionPlaceholder')}
            placeholderTextColor={colors.outline}
            className="rounded-xl bg-surface-container-lowest px-3.5 py-3 text-on-surface"
            style={{ ...INPUT_FONT, minHeight: 56, boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
          />
        </View>

        <View className="gap-2">
          <View className="flex-row items-end justify-between">
            <Text variant="label-md" className="text-on-surface-variant">
              {t('ask.details')}
            </Text>
            <Text variant="label-sm" className="text-outline">
              {body.length}/{BODY_MAX}
            </Text>
          </View>
          <TextInput maxFontSizeMultiplier={FONT_SCALE_CAP.input}
            value={body}
            onChangeText={(text) => {
              setBody(text);
              setProblem(null);
            }}
            maxLength={BODY_MAX}
            multiline
            editable={!busy}
            placeholder={t('ask.detailsPlaceholder')}
            placeholderTextColor={colors.outline}
            textAlignVertical="top"
            className="rounded-xl bg-surface-container-lowest px-3.5 py-3 text-on-surface"
            style={{ ...INPUT_FONT, minHeight: 140, boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}
          />
        </View>

        {problem ? (
          <View className="flex-row items-start gap-2 rounded-xl bg-error-container px-3 py-2.5">
            <Icon name={problem.blocked ? 'report' : 'info'} size={20} color={colors['on-error-container']} />
            <Text variant="body-sm" className="flex-1 text-on-error-container">
              {problem.message}
            </Text>
          </View>
        ) : null}

        <View className="gap-1.5 rounded-xl bg-surface-container-low p-space-sm">
          <View className="flex-row items-center gap-1.5">
            <Icon name="lock" size={16} color={colors.primary} />
            <Text variant="label-md" className="text-primary">
              {t('ask.safeTitle')}
            </Text>
          </View>
          {RULES.map((rule) => (
            <Text key={rule} variant="body-sm" className="text-on-surface-variant">
              • {t(rule)}
            </Text>
          ))}
          <Text variant="body-sm" className="mt-0.5 text-on-surface-variant">
            {t('ask.safeNote')}
          </Text>
        </View>
      </View>
    </Screen>
  );
}
