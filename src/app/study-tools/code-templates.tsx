import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { LanguageTile, MiniCode, Pill, languageColors } from '@/components/code/parts';
import { startFromTemplate } from '@/components/code/start';
import { Chips, ToolScreen } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { getLanguage, grammarFor, isLanguageId } from '@/studytools/code/languages';
import { TEMPLATE_TOPICS, templatesFor, type TemplateTopic } from '@/studytools/code/templates';
import { colors, game } from '@/theme';

/** Step two of a new project: which starter code. */
export default function ChooseTemplate() {
  const router = useRouter();
  const { language: param } = useLocalSearchParams<{ language?: string }>();
  const language = isLanguageId(param) ? getLanguage(param) : undefined;
  const all = useMemo(() => (language ? templatesFor(language.id) : []), [language]);
  const [topic, setTopic] = useState<TemplateTopic | 'all'>('all');
  const [selected, setSelected] = useState<string | null>(null);

  // The first template (the blank one) is picked until the student picks another.
  const selectedId = selected && all.some((t) => t.id === selected) ? selected : all[0]?.id;

  if (!language) return <Redirect href="/study-tools/code-languages" />;

  const topicOptions = TEMPLATE_TOPICS.filter((t) => t.id === 'all' || all.some((x) => x.topic === t.id)).map((t) => ({
    id: t.id,
    label: t.id === 'all' ? `All Templates · ${all.length}` : t.label,
  }));
  const showTopics = language.id !== 'web' && topicOptions.length > 2;
  const list = topic === 'all' ? all : all.filter((t) => t.topic === topic);
  const chosen = all.find((t) => t.id === selectedId);
  const { bg, fg } = languageColors(language.accent);
  const webTemplates = language.id !== 'web' && language.run ? templatesFor('web') : [];

  return (
    <ToolScreen title="Start with a Template" tool="code" fallback="/study-tools/code-languages">
      <View className="gap-space-md px-gutter pb-space-xl">
        <View className="gap-1">
          <Text variant="headline-lg-mobile" weight="900" accessibilityRole="header">
            Start with a template
          </Text>
          <Text variant="body-md" className="text-on-surface-variant">
            Kickstart your project with ready-made code. Everything you type is saved on this phone.
          </Text>
        </View>

        <View className="flex-row items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-sm" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <LanguageTile language={language} size={48} />
          <View className="min-w-0 flex-1">
            <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              Selected language
            </Text>
            <Text variant="headline-sm" numberOfLines={1}>
              {language.name}
            </Text>
            <Text variant="label-sm" weight="700" style={{ color: language.run ? game['mint-edge'] : colors['on-surface-variant'] }}>
              {language.run ? (language.run === 'web' ? 'Live preview in the app' : 'Runs on your phone') : 'Editor only: cannot run yet'}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Change language" onPress={() => router.replace('/study-tools/code-languages')} className="min-h-[40px] justify-center rounded-xl px-3" style={{ backgroundColor: bg }}>
            <Text variant="label-md" weight="800" style={{ color: fg }}>
              Change
            </Text>
          </Pressable>
        </View>

        {showTopics ? <Chips options={topicOptions} value={topic} onChange={setTopic} label="Template topics" /> : null}

        <View className="gap-space-sm">
          {list.map((t, i) => {
            const isSelected = t.id === selectedId;
            return (
              <Reveal key={t.id} index={i}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${t.title}. ${t.description}`}
                  onPress={() => {
                    haptic.select();
                    setSelected(t.id);
                  }}
                  className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md"
                  style={{ borderWidth: 2, borderColor: isSelected ? colors.primary : 'transparent', boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
                >
                  <View className="flex-row items-start gap-space-sm">
                    <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: bg }}>
                      <Icon name={t.icon} size={24} color={fg} />
                    </View>
                    <View className="min-w-0 flex-1 gap-1">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text variant="headline-sm" numberOfLines={1} className="shrink" style={{ fontSize: 17 }}>
                          {t.title}
                        </Text>
                        {isSelected ? <Icon name="check_circle" size={22} color={colors.primary} /> : null}
                      </View>
                      <View className="flex-row flex-wrap items-center gap-1.5">
                        <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                          {t.subtitle}
                        </Text>
                        <Pill label={t.tag} bg="rgba(255,201,60,0.3)" fg={game['yellow-edge']} />
                      </View>
                    </View>
                  </View>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {t.description}
                  </Text>
                  <MiniCode code={t.files[0].content} grammar={grammarFor(t.language, t.files[0].name)} fileName={t.files[0].name} lines={5} right={`${t.files[0].content.split('\n').length - 1} lines`} />
                  <TactileButton
                    label={isSelected ? 'Open this template' : 'Select template'}
                    tone={isSelected ? 'primary' : 'soft'}
                    size="md"
                    fullWidth
                    trailingIcon="arrow_forward"
                    onPress={() => (isSelected ? startFromTemplate(router, t) : setSelected(t.id))}
                  />
                </Pressable>
              </Reveal>
            );
          })}
        </View>

        {webTemplates.length > 0 ? (
          <View className="gap-space-sm rounded-2xl p-space-md" style={{ backgroundColor: colors['primary-fixed'] }}>
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Icon name="language" size={20} color={colors.primary} />
                <Text variant="body-lg" weight="900" style={{ color: colors['on-primary-fixed'] }}>
                  Looking for web development?
                </Text>
              </View>
              <Pill label="New" bg={colors.primary} fg={colors['on-primary']} />
            </View>
            {webTemplates.map((t) => (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                accessibilityLabel={`${t.title}. ${t.subtitle}`}
                onPress={() => startFromTemplate(router, t)}
                className="min-h-[56px] flex-row items-center gap-space-sm rounded-xl bg-surface-container-lowest px-space-sm"
              >
                <View className="h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: colors['surface-container'] }}>
                  <Icon name={t.icon} size={20} color={colors.primary} />
                </View>
                <View className="min-w-0 flex-1">
                  <Text variant="body-md" weight="800" numberOfLines={1}>
                    {t.title}
                  </Text>
                  <Text variant="label-sm" className="text-on-surface-variant" numberOfLines={1}>
                    {t.subtitle}
                  </Text>
                </View>
                <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
              </Pressable>
            ))}
          </View>
        ) : null}

        <View className="flex-row items-center gap-space-sm rounded-2xl p-space-sm" style={{ backgroundColor: colors['tertiary-fixed'] }}>
          <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: colors.tertiary }}>
            <Icon name="smart_toy" size={22} color={colors['on-tertiary']} />
          </View>
          <Text variant="body-sm" className="min-w-0 flex-1" style={{ color: colors['on-tertiary-fixed'] }}>
            <Text variant="body-sm" weight="900" style={{ color: colors['on-tertiary-fixed'] }}>
              Ollie can help:{' '}
            </Text>
            open any template, press Ask Ollie, and your code goes along with your question.
          </Text>
        </View>

        <TactileButton label="Open in Code Editor" tone="primary" size="lg" fullWidth trailingIcon="bolt" labelWeight="900" disabled={!chosen} onPress={() => chosen && startFromTemplate(router, chosen)} />
        <Text variant="label-sm" className="text-center text-on-surface-variant">
          Opening starts a new project that is saved on this phone.
        </Text>
      </View>
    </ToolScreen>
  );
}
