import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { LanguageTile, Pill } from '@/components/code/parts';
import { startBlank } from '@/components/code/start';
import { Chips, EmptyState, SearchField, ToolScreen } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useProgress, useStreak } from '@/store/user';
import { filterLanguages, LANGUAGE_FILTERS, LANGUAGES, type LanguageFilter } from '@/studytools/code/languages';
import { colors, game } from '@/theme';

/** Step one of a new project: which language. */
export default function ChooseLanguage() {
  const router = useRouter();
  const streak = useStreak();
  const { totalXp } = useProgress();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LanguageFilter>('all');
  const list = useMemo(() => filterLanguages(query, filter), [query, filter]);
  const options = LANGUAGE_FILTERS.map((f) => ({ id: f.id, label: `${f.label} · ${filterLanguages('', f.id).length}` }));

  return (
    <ToolScreen title="Choose a Language" tool="code" fallback="/study-tools/code">
      <View className="gap-space-md px-gutter pb-space-xl">
        <View className="flex-row items-center gap-space-xs">
          <Pill label={`${streak} ${streak === 1 ? 'Day' : 'Days'}`} icon="local_fire_department" bg="rgba(255,143,31,0.16)" fg={game['orange-edge']} />
          <Pill label={`${totalXp} XP`} icon="bolt" bg="rgba(255,201,60,0.3)" fg={game['yellow-edge']} />
        </View>

        <View className="gap-1">
          <Text variant="headline-lg-mobile" weight="900" accessibilityRole="header">
            Choose a Language
          </Text>
          <Text variant="body-md" className="text-on-surface-variant">
            What do you want to build today?
          </Text>
        </View>

        <SearchField value={query} onChangeText={setQuery} placeholder="Search programming languages..." label="Search languages" />
        <Chips options={options} value={filter} onChange={setFilter} label="Language filters" />

        {list.length === 0 ? (
          <EmptyState icon="search_off" title="No language found" body={`Nothing matches "${query.trim()}". Try Python, JavaScript or HTML.`} action={<TactileButton label="Clear search" tone="soft" size="sm" onPress={() => { setQuery(''); setFilter('all'); }} />} />
        ) : (
          <View className="gap-space-sm">
            {list.map((l, i) => (
              <Reveal key={l.id} index={i}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${l.name}. ${l.tagline}. ${l.run ? 'Can run code.' : 'Editor only.'} Choose a template.`}
                  onPress={() => {
                    haptic.tap();
                    router.push({ pathname: '/study-tools/code-templates', params: { language: l.id } });
                  }}
                  className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md"
                  style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}
                >
                  <View className="flex-row items-start gap-space-sm">
                    <LanguageTile language={l} size={48} />
                    <View className="min-w-0 flex-1">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text variant="headline-sm" numberOfLines={1} className="shrink" style={{ fontSize: 18 }}>
                          {l.name}
                        </Text>
                        <Pill label={l.badge} bg={l.run ? 'rgba(34,197,94,0.16)' : colors['surface-container']} fg={l.run ? game['mint-edge'] : colors['on-surface-variant']} />
                      </View>
                      <Text variant="label-md" weight="700" className="text-on-surface-variant">
                        {l.tagline}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row flex-wrap gap-1.5">
                    {l.run ? <Pill label={l.run === 'web' ? 'Live Preview' : 'Run Code'} icon="bolt" bg="rgba(34,197,94,0.16)" fg={game['mint-edge']} /> : <Pill label="Editor only" icon="edit_note" bg={colors['surface-container']} fg={colors['on-surface-variant']} />}
                    <Pill label="Syntax Highlighting" icon="palette" bg={colors['tertiary-fixed']} fg={colors.tertiary} />
                    {l.gce ? <Pill label="GCE Spec" icon="verified" bg={colors['primary-fixed']} fg={colors.primary} /> : null}
                  </View>
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {l.blurb}
                  </Text>
                  <View className="flex-row items-center justify-between border-t pt-space-sm" style={{ borderColor: colors['outline-variant'] }}>
                    <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                      {l.runtime}
                    </Text>
                    <View className="flex-row items-center gap-1">
                      <Text variant="label-md" weight="800" className="text-primary">
                        Choose a template
                      </Text>
                      <Icon name="arrow_forward" size={16} color={colors.primary} />
                    </View>
                  </View>
                </Pressable>
              </Reveal>
            ))}
          </View>
        )}

        <View className="gap-1 rounded-2xl p-space-md" style={{ backgroundColor: colors['tertiary-fixed'] }}>
          <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-tertiary">
            Professor Ollie · Exam tip
          </Text>
          <Text variant="body-sm" style={{ color: colors['on-tertiary-fixed'] }}>
            Computer science papers lean heavily on algorithms and pseudo-code. Python is the quickest way to practise them here: it runs on your phone, with input and output like a real exam program.
          </Text>
        </View>

        <View className="flex-row items-center justify-between gap-space-sm rounded-2xl bg-surface-container-lowest p-space-sm" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <View className="min-w-0 flex-1 flex-row items-center gap-space-sm">
            <View className="h-12 w-12 items-center justify-center rounded-xl" style={{ backgroundColor: 'rgba(255,201,60,0.3)' }}>
              <Icon name="edit_note" size={26} color={game['yellow-edge']} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                Quick action
              </Text>
              <Text variant="body-md" weight="900" numberOfLines={1}>
                Custom scratchpad
              </Text>
            </View>
          </View>
          <TactileButton label="Blank file" tone="pill" size="sm" trailingIcon="add" onPress={() => startBlank(router, LANGUAGES[0].id)} />
        </View>
      </View>
    </ToolScreen>
  );
}
