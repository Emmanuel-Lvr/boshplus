import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Alert, Linking, Pressable, View } from 'react-native';

import { pathInfo } from '@/academic';
import { accountsEnabled } from '@/auth/config';
import { images } from '@/assets';
import type { AcademicPath } from '@/academic/types';
import { Col, K, KCard, Ms, Rise, Row, T, kp } from '@/components/kit';
import { useConfirmLogOut, useNow } from '@/components/profile/accountHooks';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { Group, NavRow, SettingsPage, ToggleRow } from '@/components/settings/SettingsParts';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { useSessionStore } from '@/store/session';
import { describeBackup } from '@/sync/describe';
import { useSyncStore } from '@/sync/state';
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
  const { name } = useProgress();
  const premium = usePremium();
  const avatar = useUserStore((s) => s.avatar);
  const language = useSettingsStore((s) => s.language);
  const aiConsent = useSettingsStore((s) => s.aiConsent);
  const tutorMode = useSettingsStore((s) => s.tutorMode);
  const reminders = useSettingsStore((s) => s.reminders);
  const streakAlert = useSettingsStore((s) => s.streakAlert);
  const pushAlerts = useSettingsStore((s) => s.pushAlerts);
  const naturalVoice = useSettingsStore((s) => s.naturalVoice);
  const soundEffects = useSettingsStore((s) => s.soundEffects);

  const status = useSyncStore((st) => st.status);
  const lastSyncedAt = useSyncStore((st) => st.lastSyncedAt);
  const now = useNow(lastSyncedAt);
  const { confirm: confirmLogOut, busy: loggingOut } = useConfirmLogOut();
  // Without accounts there is no backup to describe, and logging out simply ends the session on this phone.
  const backup = accountsEnabled ? describeBackup(status, lastSyncedAt, now, t) : t('settings.onThisPhone');
  const signOut = () => {
    if (loggingOut) return;
    if (accountsEnabled) {
      confirmLogOut();
      return;
    }
    haptic.warning();
    Alert.alert(t('account.logOutTitle'), t('settings.logOutLocal'), [
      { text: t('account.stay'), style: 'cancel' },
      { text: t('account.logOut'), style: 'destructive', onPress: () => useSessionStore.getState().signOut() },
    ]);
  };

  const go = (path: string) => router.push(path as never);
  const onOff = (on: boolean) => (on ? t('settings.on') : t('settings.off'));
  const alertsOn = reminders || streakAlert || pushAlerts;
  const contact = () => {
    Linking.openURL(`mailto:${LEGAL.contactEmail}`).catch(() => Alert.alert(t('settings.contact'), LEGAL.contactEmail));
  };

  return (
    <SettingsPage title={t('settings.screenTitle')}>
      <Rise>
        <KCard tight onPress={() => go('/settings/account')} accessibilityRole="link" accessibilityLabel={`${name}. ${backup}. ${t('settings.rowAccount')}`}>
          <Row gap={12}>
            <View style={{ borderRadius: 999, borderWidth: 3, borderColor: K.gold }}>
              <StudentAvatar id={avatar} size={52} />
            </View>
            <Col f1 gap={2}>
              <T k="h3" numberOfLines={1}>
                {name}
              </T>
              <Row gap={6}>
                <ArtIcon name="icon-cloud-sync" size={20} />
                <T k="sm" color={kp().sub} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {backup}
                </T>
              </Row>
            </Col>
            <T k="sm" w="800" color={kp().primary}>
              {t('settings.rowAccount')}
            </T>
            <Ms name="chevron_right" color={kp().mute} />
          </Row>
        </KCard>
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

      <Group label={t('settings.groupStudies')} index={1}>
        <NavRow icon="school" art={PATH_ART[profile.path]} tone="secondary" title={t('settings.rowPath')} value={pathInfo(profile.path).short} onPress={() => router.push('/academic-profile')} />
        <ToggleRow icon="lightbulb" art="ui-hint" tone="tertiary" title={t('settings.tutorHints')} help={t('settings.hintsShort')} value={tutorMode === 'guided'} onChange={(on) => useSettingsStore.getState().setTutorMode(on ? 'guided' : 'direct')} />
        <NavRow icon="psychology" art="icon-explain" tone="tertiary" title={t('settings.rowStudy')} onPress={() => go('/settings/study')} />
      </Group>

      <Group label={t('settings.groupLook')} index={2}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 }}>
          <ArtIcon name="icon-languages" size={36} />
          <T k="b" w="800" style={{ flex: 1 }}>
            {t('settings.language')}
          </T>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('settings.language')} style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 999, backgroundColor: kp().halo }}>
            {(['en', 'fr'] as const).map((id) => {
              const on = language === id;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  accessibilityLabel={LANGUAGE_NAME[id]}
                  onPress={() => {
                    haptic.select();
                    useSettingsStore.getState().setLanguage(id);
                  }}
                  style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? kp().card : 'transparent', boxShadow: on ? '0 3px 0 0 #c3c7ff' : undefined }}
                >
                  <T k="sm" w="900" color={on ? kp().text : kp().sub}>
                    {LANGUAGE_NAME[id]}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </View>
        <ToggleRow
          icon="volume_up"
          art="ui-listen"
          tone="secondary"
          title={t('settings.sounds')}
          help={t('settings.soundsShort')}
          value={soundEffects}
          onChange={(on) => {
            useSettingsStore.getState().setSoundEffects(on);
            if (on) playSound('correct');
          }}
        />
        <NavRow icon="record_voice_over" art="icon-read-aloud" tone="primary" title={t('settings.sectionVoice')} value={onOff(naturalVoice)} onPress={() => go('/settings/voice')} />
      </Group>

      <Group label={t('settings.groupPhone')} index={3}>
        <NavRow icon="notifications" art="icon-bell" tone="secondary" title={t('settings.rowAlerts')} value={onOff(alertsOn)} onPress={() => go('/settings/alerts')} />
        <NavRow icon="download" art="icon-saved" tone="primary" title={t('dl.row')} detail={t('dl.rowDetail')} onPress={() => go('/settings/offline-lessons')} />
      </Group>

      <Group label={t('settings.groupHelp')} index={4}>
        <NavRow icon="mail" art="icon-mail" tone="neutral" title={t('settings.contact')} detail={t('settings.contactDetail')} onPress={contact} />
        <NavRow icon="shield" art="icon-safe" tone="tertiary" title={t('settings.sectionAi')} value={onOff(aiConsent)} onPress={() => go('/settings/ai-privacy')} />
        <NavRow icon="info" art="logo" tone="neutral" title={t('settings.rowAbout')} value={t('settings.version', { version: Constants.expoConfig?.version ?? '1.0.0' })} onPress={() => go('/settings/about')} />
      </Group>

      {isOwner ? (
        <Group label={t('settings.groupOwner')} index={5}>
          <NavRow icon="admin_panel_settings" art="admin-moderation" tone="danger" title="Moderation" detail="Review what students reported" onPress={() => router.push('/moderation')} />
          <NavRow icon="edit_note" art="admin-lesson-studio" tone="danger" title="Lesson Studio" detail="Write, check and approve lessons" onPress={() => router.push('/lesson-studio')} />
          <NavRow icon="api" art="admin-api" tone="danger" title="API Management" detail="Outside sources: status, switches, tests" onPress={() => router.push('/api-management')} />
        </Group>
      ) : null}

      <KCard tight onPress={signOut} accessibilityRole="button" accessibilityLabel={t('account.logOut')} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 56, opacity: loggingOut ? 0.6 : 1 }}>
        <ArtIcon name="icon-logout" size={30} />
        <T w="900" color={kp().roseInk}>
          {loggingOut ? t('account.wait') : t('account.logOut')}
        </T>
      </KCard>
    </SettingsPage>
  );
}

/** The exam row's picture: GCE (O and A Level), HND or BTS. */
const PATH_ART: Record<AcademicPath, ArtName> = { GCE_OL: 'path-gce', GCE_AL: 'path-gce', HND: 'path-hnd', BTS: 'path-bts' };
