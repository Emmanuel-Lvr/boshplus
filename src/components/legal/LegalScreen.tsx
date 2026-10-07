import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { LEGAL, type LegalDocument } from '@/legal/documents';
import { colors } from '@/theme';

/**
 * A long document (the Privacy Policy or the Terms) with a back button. It sits outside both the signed-in and the
 * signed-out parts of the app, so it opens from the sign-up screen and from Profile alike.
 */
export function LegalScreen({ document }: { document: LegalDocument }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="h-16 flex-row items-center gap-space-sm px-margin" style={{ boxShadow: '0 1px 8px rgba(0,0,0,0.04)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} className="h-11 w-11 items-center justify-center rounded-xl">
          <Icon name="arrow_back" size={24} color={colors['on-surface-variant']} />
        </Pressable>
        <Text variant="headline-sm" accessibilityRole="header" numberOfLines={1} className="flex-1">
          {document.title}
        </Text>
      </View>
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: Math.max(insets.bottom, 16) + 32 }} showsVerticalScrollIndicator={false}>
        <View className="w-full max-w-md gap-space-md self-center">
          <Text variant="label-sm" className="uppercase tracking-wider text-on-surface-variant">
            Last updated {LEGAL.updated}
          </Text>
          {document.intro.map((paragraph) => (
            <Text key={paragraph} variant="body-md" className="text-on-surface-variant">
              {paragraph}
            </Text>
          ))}
          {document.sections.map((section, index) => (
            <View key={section.heading} className="gap-2 pt-2">
              <Text variant="headline-sm" accessibilityRole="header">
                {index + 1}. {section.heading}
              </Text>
              {section.paragraphs?.map((paragraph) => (
                <Text key={paragraph} variant="body-md" className="text-on-surface-variant">
                  {paragraph}
                </Text>
              ))}
              {section.bullets?.map((bullet) => (
                <View key={bullet} className="flex-row gap-2 pr-2">
                  <Text variant="body-md" className="text-on-surface-variant">
                    •
                  </Text>
                  <Text variant="body-md" className="flex-1 text-on-surface-variant">
                    {bullet}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
