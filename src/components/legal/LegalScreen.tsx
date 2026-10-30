import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackHeader } from '@/components/layout/BackHeader';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { LEGAL, type LegalDocument } from '@/legal/documents';
import { colors } from '@/theme';

/**
 * A long document (the Privacy Policy or the Terms) with a back button. It sits outside both the signed-in and the
 * signed-out parts of the app, so it opens from the sign-up screen and from Settings alike. Each section is its own card with a
 * numbered badge, so a long text is easy to find your place in.
 */
export function LegalScreen({ document }: { document: LegalDocument }) {
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-surface">
      <BackHeader title={document.title} />
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 32 }} showsVerticalScrollIndicator={false}>
        <View className="w-full max-w-md gap-space-md self-center">
          <Reveal index={0} className="gap-2 rounded-2xl bg-primary-fixed p-4">
            <View className="flex-row items-center gap-1.5">
              <Icon name="event" size={16} color={colors.primary} />
              <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-primary">
                Last updated {LEGAL.updated}
              </Text>
            </View>
            {document.intro.map((paragraph) => (
              <Text key={paragraph} variant="body-md" className="text-on-surface">
                {paragraph}
              </Text>
            ))}
          </Reveal>
          {document.sections.map((section, index) => (
            <Reveal key={section.heading} index={Math.min(index + 1, 6)} className="gap-2 rounded-2xl bg-surface-container-lowest p-4" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
              <View className="flex-row items-center gap-2.5">
                <View className="h-7 w-7 items-center justify-center rounded-full bg-surface-container-high">
                  <Text variant="label-sm" weight="900" className="text-primary">
                    {index + 1}
                  </Text>
                </View>
                <Text variant="headline-sm" accessibilityRole="header" className="flex-1">
                  {section.heading}
                </Text>
              </View>
              {section.paragraphs?.map((paragraph) => (
                <Text key={paragraph} variant="body-md" className="text-on-surface-variant">
                  {paragraph}
                </Text>
              ))}
              {section.bullets?.map((bullet) => (
                <View key={bullet} className="flex-row gap-2 pr-2">
                  <View className="mt-2 h-1.5 w-1.5 rounded-full bg-primary" />
                  <Text variant="body-md" className="flex-1 text-on-surface-variant">
                    {bullet}
                  </Text>
                </View>
              ))}
            </Reveal>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
