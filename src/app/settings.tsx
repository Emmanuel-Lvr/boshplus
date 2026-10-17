import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accountsEnabled } from '@/auth/config';
import { BackHeader } from '@/components/layout/BackHeader';
import { AccountCard } from '@/components/profile/AccountCard';
import { PhoneVoiceInfo } from '@/components/settings/PhoneVoiceInfo';
import { PushAlertsRow } from '@/components/settings/PushAlertsRow';
import { RemindersRows } from '@/components/settings/RemindersRows';
import { LinkRow, SettingsSection, SwitchRow } from '@/components/settings/SettingsParts';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { LEGAL } from '@/legal/documents';
import { useIsAdmin } from '@/moderation/useIsAdmin';
import { useScanStore } from '@/store/scan';
import { useSessionStore } from '@/store/session';
import { useSettingsStore, type Language } from '@/store/settings';
import { useTutorStore } from '@/store/tutor';
import { colors } from '@/theme';

const LANGUAGES: { id: Language; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
];

/** The student's account, language, AI and privacy choices, voice, study preferences, and the legal pages. Opened from Profile. */
export default function SettingsScreen() {
  const t = useT();
  const router = useRouter();
  // Only the owner (the server's ADMIN_USER_IDS) sees the moderation page.
  const isOwner = useIsAdmin();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);
  const aiConsent = useSettingsStore((s) => s.aiConsent);
  const analytics = useSettingsStore((s) => s.analytics);
  const naturalVoice = useSettingsStore((s) => s.naturalVoice);
  const soundEffects = useSettingsStore((s) => s.soundEffects);
  const ollieTips = useSettingsStore((s) => s.ollieTips);
  const tutorMode = useSettingsStore((s) => s.tutorMode);
  const { setLanguage, setAiConsent, setAnalytics, setNaturalVoice, setSoundEffects, setOllieTips, setTutorMode } = useSettingsStore.getState();

  const clearAiData = () =>
    Alert.alert(t('settings.clearTitle'), t('settings.clearBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('settings.clearYes'),
        style: 'destructive',
        onPress: () => {
          useTutorStore.getState().clearAll();
          useScanStore.setState({ history: [] });
          haptic.success();
          Alert.alert(t('settings.cleared'));
        },
      },
    ]);

  const contact = () => {
    Linking.openURL(`mailto:${LEGAL.contactEmail}`).catch(() => Alert.alert(t('settings.contact'), LEGAL.contactEmail));
  };

  return (
    <View className="flex-1 bg-surface">
      <BackHeader title={t('settings.screenTitle')} />
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: Math.max(insets.bottom, 16) + 32 }} showsVerticalScrollIndicator={false}>
        <View className="w-full max-w-md gap-space-md self-center">
          {accountsEnabled ? (
            <Reveal index={0}>
              <AccountCard />
            </Reveal>
          ) : (
            <SettingsSection icon="account_circle" title="Your account" index={0}>
              <Text variant="body-sm" className="text-on-surface-variant">
                Your progress stays saved on this device. Log back in with the same email to continue.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptic.warning();
                  Alert.alert('Log out?', 'Your progress stays saved on this device. Log back in with the same email to continue.', [
                    { text: 'Stay', style: 'cancel' },
                    { text: 'Log out', style: 'destructive', onPress: () => useSessionStore.getState().signOut() },
                  ]);
                }}
                className="h-12 flex-row items-center justify-center gap-2 rounded-xl bg-surface-container-high"
              >
                <Icon name="logout" size={20} color={colors['on-surface-variant']} />
                <Text variant="label-lg" className="text-on-surface-variant">
                  Log out
                </Text>
              </Pressable>
            </SettingsSection>
          )}

          <SettingsSection icon="language" title={t('settings.language')} index={1}>
            <View className="flex-row gap-1 rounded-2xl bg-surface-container p-1">
              {LANGUAGES.map((l) => {
                const on = language === l.id;
                return (
                  <Pressable
                    key={l.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      haptic.select();
                      setLanguage(l.id);
                    }}
                    className="flex-1 items-center rounded-xl py-2.5"
                    style={{ backgroundColor: on ? colors.primary : 'transparent' }}
                  >
                    <Text variant="label-lg" weight="700" style={{ color: on ? colors['on-primary'] : colors['on-surface'] }}>
                      {l.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </SettingsSection>

          <SettingsSection icon="shield" title={t('settings.sectionAi')} index={2}>
            <SwitchRow title={t('settings.ai')} help={t('settings.aiHelp')} value={aiConsent} onChange={setAiConsent} />
            <SwitchRow title={t('settings.analytics')} help={t('settings.analyticsHelp')} value={analytics} onChange={setAnalytics} />
            <Pressable accessibilityRole="button" onPress={clearAiData} className="h-11 flex-row items-center justify-center gap-1.5 rounded-xl bg-surface-container-high">
              <Icon name="delete" size={18} color={colors.error} />
              <Text variant="label-md" weight="700" style={{ color: colors.error }}>
                {t('settings.clear')}
              </Text>
            </Pressable>
          </SettingsSection>

          <SettingsSection icon="record_voice_over" title={t('settings.sectionVoice')} index={3}>
            <SwitchRow title={t('settings.voice')} help={t('settings.voiceHelp')} value={naturalVoice} onChange={setNaturalVoice} />
            <PhoneVoiceInfo />
            <SwitchRow
              title={t('settings.sounds')}
              help={t('settings.soundsHelp')}
              value={soundEffects}
              onChange={(on) => {
                setSoundEffects(on);
                // Turning them on plays one, so the student hears what they asked for.
                if (on) playSound('correct');
              }}
            />
          </SettingsSection>

          <SettingsSection icon="school" title={t('settings.sectionStudy')} index={4}>
            <SwitchRow title={t('settings.tutorHints')} help={t('settings.tutorHintsHelp')} value={tutorMode === 'guided'} onChange={(on) => setTutorMode(on ? 'guided' : 'direct')} />
            <SwitchRow title={t('settings.ollieTips')} help={t('settings.ollieTipsHelp')} value={ollieTips} onChange={setOllieTips} />
            <RemindersRows />
            <PushAlertsRow />
          </SettingsSection>

          <SettingsSection icon="info" title={t('settings.sectionAbout')} index={5}>
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('settings.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
            </Text>
            <LinkRow title={t('settings.privacyPolicy')} onPress={() => router.push('/privacy')} />
            <LinkRow title={t('settings.terms')} onPress={() => router.push('/terms')} />
            <LinkRow title={t('settings.contact')} detail={LEGAL.contactEmail} onPress={contact} />
          </SettingsSection>

          {isOwner ? (
            <SettingsSection icon="admin_panel_settings" title="Moderation" index={6}>
              <LinkRow title="Reported and hidden posts" detail="Review what students reported" onPress={() => router.push('/moderation')} />
            </SettingsSection>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
