import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Alert, Linking, Pressable, View } from 'react-native';

import { pathInfo } from '@/academic';
import { accountsEnabled } from '@/auth/config';
import { images } from '@/assets';
import { Col, Hero, K, KCard, KPill, Ms, Rise, Row, T, kp } from '@/components/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Group, NavRow, SettingsPage } from '@/components/settings/SettingsParts';
import { usePremium } from '@/premium/store';
import { useT } from '@/i18n';
import { LEGAL } from '@/legal/documents';
import { useIsAdmin } from '@/moderation/useIsAdmin';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useProgress, useUserStore } from '@/store/user';

const LANGUAGE_NAME = { en: 'English', fr: 'Français' } as const;

/** Settings: who you are at the top, then one row for each kind of choice. Each row opens its own screen. */
export default function SettingsHub() {
  const t = useT();
  const router = useRouter();
  const isOwner = useIsAdmin();
  const profile = useAcademicProfile();
  const { name, level, streak } = useProgress();
  const premium = usePremium();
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
      <Rise>
        <Hero style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable accessibilityRole="link" accessibilityLabel={`${name}. ${t('settings.rowAccount')}`} onPress={() => go('/settings/account')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1, minWidth: 0 }}>
            <View style={{ borderRadius: 999, borderWidth: 3, borderColor: K.gold }}>
              <StudentAvatar id={avatar} size={58} />
            </View>
            <Col gap={6} f1>
              <View>
                <T k="h2" color="#fff" numberOfLines={1}>
                  {name}
                </T>
                <T k="sm" color="#c9ceff" numberOfLines={1}>
                  {email ?? pathInfo(profile.path).short}
                </T>
              </View>
              <Row gap={6} wrap>
                <KPill xp upper label={t('settings.levelPill', { n: level })} />
                <KPill bg="rgba(255,255,255,0.14)" fg="#fff" upper icon="local_fire_department" label={t('settings.streakPill', { n: streak })} />
              </Row>
            </Col>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.changePicture')} onPress={() => go('/academic-profile')} style={{ width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' }}>
            <Ms name="edit" color="#fff" />
          </Pressable>
        </Hero>
      </Rise>

      <KCard tight bg={kp().goldBg} borderColor={K.gold} lipColor="#E0A800" onPress={() => go('/premium')} accessibilityRole="button" accessibilityLabel={`BoshPlus Premium. ${premium ? t('pf.premiumOn') : t('pf.premiumRow')}`}>
        <Row gap={12}>
          <Image source={images.premium} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
          <Col f1>
            <T k="b" w="800">
              BoshPlus Premium
            </T>
            <T k="sm" color={kp().sub}>
              {premium ? t('pf.premiumOn') : t('pf.premiumRow')}
            </T>
          </Col>
          <Ms name="arrow_forward" color={kp().goldInk} />
        </Row>
      </KCard>

      <Group label={t('settings.groupAccount')} index={1}>
        <NavRow icon="cloud_sync" art="icon-cloud-sync" tone="primary" title={t('settings.rowAccount')} value={accountsEnabled ? t('settings.signedIn') : t('settings.onThisPhone')} onPress={() => go('/settings/account')} />
        <NavRow icon="school" art="path-gce" tone="secondary" title={t('settings.rowPath')} value={pathInfo(profile.path).short} onPress={() => router.push('/academic-profile')} />
      </Group>

      <Group label={t('settings.groupPreferences')} index={2}>
        <NavRow icon="notifications" art="icon-bell" tone="secondary" title={t('settings.rowAlerts')} value={onOff(alertsOn)} onPress={() => go('/settings/alerts')} />
        <NavRow icon="psychology" art="icon-explain" tone="tertiary" title={t('settings.rowStudy')} value={tutorMode === 'guided' ? t('settings.hintsFirst') : t('settings.directAnswers')} onPress={() => go('/settings/study')} />
        <NavRow icon="record_voice_over" art="icon-read-aloud" tone="primary" title={t('settings.sectionVoice')} value={onOff(naturalVoice || soundEffects)} onPress={() => go('/settings/voice')} />
        <NavRow icon="language" art="icon-languages" tone="neutral" title={t('settings.language')} value={LANGUAGE_NAME[language]} onPress={() => go('/settings/language')} />
        <NavRow icon="download" art="icon-saved" tone="primary" title={t('dl.row')} detail={t('dl.rowDetail')} onPress={() => go('/settings/offline-lessons')} />
      </Group>

      <Group label={t('settings.groupPrivacy')} index={3}>
        <NavRow icon="shield" art="icon-safe" tone="tertiary" title={t('settings.sectionAi')} value={onOff(aiConsent)} onPress={() => go('/settings/ai-privacy')} />
      </Group>

      <Group label={t('settings.groupHelp')} index={4}>
        <NavRow icon="info" art="logo" tone="neutral" title={t('settings.rowAbout')} value={t('settings.version', { version: Constants.expoConfig?.version ?? '1.0.0' })} onPress={() => go('/settings/about')} />
        <NavRow icon="mail" art="icon-mail" tone="neutral" title={t('settings.contact')} detail={t('settings.contactDetail')} onPress={contact} />
      </Group>

      {isOwner ? (
        <Group label={t('settings.groupOwner')} index={5}>
          <NavRow icon="admin_panel_settings" art="admin-moderation" tone="danger" title="Moderation" detail="Review what students reported" onPress={() => router.push('/moderation')} />
          <NavRow icon="edit_note" art="admin-lesson-studio" tone="danger" title="Lesson Studio" detail="Write, check and approve lessons" onPress={() => router.push('/lesson-studio')} />
          <NavRow icon="api" art="admin-api" tone="danger" title="API Management" detail="Outside sources: status, switches, tests" onPress={() => router.push('/api-management')} />
        </Group>
      ) : null}
    </SettingsPage>
  );
}
