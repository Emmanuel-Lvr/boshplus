import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Alert, Linking, Pressable, View } from 'react-native';

import { pathInfo } from '@/academic';
import { accountsEnabled } from '@/auth/config';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Group, NavRow, SettingsPage } from '@/components/settings/SettingsParts';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { LEGAL } from '@/legal/documents';
import { useIsAdmin } from '@/moderation/useIsAdmin';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useProgress, useUserStore } from '@/store/user';
import { colors } from '@/theme';

const LANGUAGE_NAME = { en: 'English', fr: 'Français' } as const;

/** Settings: who you are at the top, then one row for each kind of choice. Each row opens its own screen. */
export default function SettingsHub() {
  const t = useT();
  const router = useRouter();
  const isOwner = useIsAdmin();
  const profile = useAcademicProfile();
  const { name, level, totalXp } = useProgress();
  const avatar = useUserStore((s) => s.avatar);
  const email = useUserStore((s) => s.email);
  const language = useSettingsStore((s) => s.language);
  const aiConsent = useSettingsStore((s) => s.aiConsent);
  const tutorMode = useSettingsStore((s) => s.tutorMode);
  const reminders = useSettingsStore((s) => s.reminders);
  const streakAlert = useSettingsStore((s) => s.streakAlert);
  const pushAlerts = useSettingsStore((s) => s.pushAlerts);
  const naturalVoice = useSettingsStore((s) => s.naturalVoice);
  const soundEffects = useSettingsStore((s) => s.soundEffects);

  const go = (path: string) => router.push(path as never);
  const onOff = (on: boolean) => (on ? t('settings.on') : t('settings.off'));
  const alertsOn = reminders || streakAlert || pushAlerts;
  const contact = () => {
    Linking.openURL(`mailto:${LEGAL.contactEmail}`).catch(() => Alert.alert(t('settings.contact'), LEGAL.contactEmail));
  };

  return (
    <SettingsPage title={t('settings.screenTitle')}>
      <Reveal index={0}>
        <Pressable accessibilityRole="link" accessibilityLabel={`${name}. ${t('settings.rowAccount')}`} onPress={() => go('/settings/account')} className="flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest p-4" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <StudentAvatar id={avatar} size={56} />
          <View className="min-w-0 flex-1">
            <Text variant="headline-sm" numberOfLines={1}>
              {name}
            </Text>
            <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
              {email ?? t('settings.levelLine', { n: level, xp: totalXp.toLocaleString('en-US') })}
            </Text>
            {email ? (
              <Text variant="label-sm" className="text-primary">
                {t('settings.levelLine', { n: level, xp: totalXp.toLocaleString('en-US') })}
              </Text>
            ) : null}
          </View>
          <Icon name="chevron_right" size={22} color={colors.outline} />
        </Pressable>
      </Reveal>

      <Group label={t('settings.groupAccount')} index={1}>
        <NavRow icon="cloud_sync" tone="primary" title={t('settings.rowAccount')} value={accountsEnabled ? t('settings.signedIn') : t('settings.onThisPhone')} onPress={() => go('/settings/account')} />
        <NavRow icon="school" tone="secondary" title={t('settings.rowPath')} value={pathInfo(profile.path).short} onPress={() => router.push('/academic-profile')} />
      </Group>

      <Group label={t('settings.groupPreferences')} index={2}>
        <NavRow icon="notifications" tone="secondary" title={t('settings.rowAlerts')} value={onOff(alertsOn)} onPress={() => go('/settings/alerts')} />
        <NavRow icon="psychology" tone="tertiary" title={t('settings.rowStudy')} value={tutorMode === 'guided' ? t('settings.hintsFirst') : t('settings.directAnswers')} onPress={() => go('/settings/study')} />
        <NavRow icon="record_voice_over" tone="primary" title={t('settings.sectionVoice')} value={onOff(naturalVoice || soundEffects)} onPress={() => go('/settings/voice')} />
        <NavRow icon="language" tone="neutral" title={t('settings.language')} value={LANGUAGE_NAME[language]} onPress={() => go('/settings/language')} />
      </Group>

      <Group label={t('settings.groupPrivacy')} index={3}>
        <NavRow icon="shield" tone="tertiary" title={t('settings.sectionAi')} value={onOff(aiConsent)} onPress={() => go('/settings/ai-privacy')} />
      </Group>

      <Group label={t('settings.groupHelp')} index={4}>
        <NavRow icon="info" tone="neutral" title={t('settings.rowAbout')} value={t('settings.version', { version: Constants.expoConfig?.version ?? '1.0.0' })} onPress={() => go('/settings/about')} />
        <NavRow icon="mail" tone="neutral" title={t('settings.contact')} detail={t('settings.contactDetail')} onPress={contact} />
      </Group>

      {isOwner ? (
        <Group label={t('settings.groupOwner')} index={5}>
          <NavRow icon="admin_panel_settings" tone="danger" title="Moderation" detail="Review what students reported" onPress={() => router.push('/moderation')} />
        </Group>
      ) : null}
    </SettingsPage>
  );
}
