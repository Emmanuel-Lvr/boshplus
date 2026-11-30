import { useUser } from '@clerk/expo';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { deleteAccount } from '@/auth/accountActions';
import { Btn, Col, Grid, Ico, K, KCard, Ms, Note, Rise, Row, T, kp, tint } from '@/components/kit';
import { StudentAvatar } from '@/components/profile/StudentAvatar';
import { ActionRow, Group, ToggleRow } from '@/components/settings/SettingsParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { badgeList } from '@/data/profile';
import { useT } from '@/i18n';
import { useConfirmLogOut, useNow } from './accountHooks';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import { useProgress, useUserStore } from '@/store/user';
import { syncNow } from '@/sync';
import { describeBackup } from '@/sync/describe';
import { useSyncStore } from '@/sync/state';


/** The signed-in student's account: how safe their progress is, the chat backup, logging out, and deleting everything. */
export function AccountCard() {
  const { user } = useUser();
  const t = useT();
  const email = useUserStore((s) => s.email) ?? user?.primaryEmailAddress?.emailAddress ?? null;
  const syncChats = useSettingsStore((s) => s.syncChats);
  const status = useSyncStore((s) => s.status);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const now = useNow(lastSyncedAt);
  const [busy, setBusy] = useState(false);

  const working = status === 'syncing';
  const problem = status === 'offline' || status === 'error';

  const { confirm: confirmLogOut, busy: loggingOut } = useConfirmLogOut();

  const runDelete = async () => {
    setBusy(true);
    const outcome = await deleteAccount({ deleteLogin: user ? () => user.delete() : undefined });
    setBusy(false);
    if (!outcome.ok) {
      const offline = outcome.reason === 'offline';
      Alert.alert(offline ? t('account.noConnection') : t('account.deleteFailed'), offline ? t('account.deleteOffline') : t('account.deleteRetry'));
    } else if (outcome.loginRemoved) {
      Alert.alert(t('account.deleted'), t('account.deletedBody'));
    } else {
      Alert.alert(t('account.dataDeleted'), t('account.dataDeletedBody'));
    }
  };

  const confirmDelete = () => {
    haptic.warning();
    Alert.alert(t('account.deleteTitle'), t('account.deleteBody'), [
      { text: t('account.cancel'), style: 'cancel' },
      { text: t('account.delete'), style: 'destructive', onPress: () => void runDelete() },
    ]);
  };

  const p = kp();
  const avatar = useUserStore((s) => s.avatar);
  const progress = useProgress();
  const badges = badgeList(progress).filter((b) => !b.locked).length;
  const safe = !problem && !working && lastSyncedAt != null;
  return (
    <>
      <Rise>
        <KCard>
          <Row gap={14}>
            <StudentAvatar id={avatar} size={64} />
            <Col gap={2} f1>
              <T k="h3">{progress.name || t('account.student')}</T>
              {email ? (
                <T k="sm" color={p.sub} numberOfLines={1} accessibilityLabel={`${t('account.signedInAs')} ${email}`}>
                  {email}
                </T>
              ) : null}
              <Row gap={4} style={{ marginTop: 4 }}>
                <Ms name="verified" fill size={18} color={K.mint} />
                <T k="lbl" color={K.mint}>
                  {t('account.signedIn')}
                </T>
              </Row>
            </Col>
          </Row>
        </KCard>
      </Rise>

      <Rise delay={60}>
        <KCard tight borderColor={safe ? K.mint : problem ? K.rose : undefined} lipColor={safe ? K.mint : problem ? K.rose : undefined} style={{ gap: 12 }}>
          <Row gap={12}>
            {problem ? <Ico round tone="rose" icon="cloud_off" /> : <ArtIcon name="icon-cloud-sync" size={44} />}
            <Col f1>
              <T w="800">{problem ? t('account.backupProblem') : t('account.progressSafe')}</T>
              <T k="sm" color={p.sub}>
                {describeBackup(status, lastSyncedAt, now, t)}
              </T>
            </Col>
          </Row>
          <Grid cols={3} gap={8}>
            <Stat tone="gold" icon="bolt" value={progress.totalXp.toLocaleString()} label={t('account.statXp')} />
            <Stat tone="orange" icon="local_fire_department" value={String(progress.streak)} label={t('account.statStreak')} />
            <Stat tone="violet" icon="military_tech" value={String(badges)} label={t('account.statBadges')} />
          </Grid>
          <Btn
            sm
            tone="soft"
            icon="sync"
            label={t('account.backUpNow')}
            disabled={working}
            onPress={() => {
              haptic.tap();
              syncNow();
            }}
          />
        </KCard>
      </Rise>

      <Group label={t('account.backup')} note={t('account.backupNote')} index={1}>
        <ToggleRow
          icon="chat" art="icon-cloud-sync"
          tone="tertiary"
          title={t('account.backUpChats')}
          help={t('account.backUpChatsHelp')}
          value={syncChats}
          onChange={(value) => useSettingsStore.getState().setSyncChats(value)}
        />
      </Group>

      <Note icon="devices" iconColor={p.primary}>
        {t('account.devicesNote')}
      </Note>

      <Btn tone="ghost" icon="logout" label={busy || loggingOut ? t('account.wait') : t('account.logOut')} disabled={busy || loggingOut} onPress={confirmLogOut} />

      <Group label={t('account.danger')} note={t('account.dangerNote')} index={2}>
        <ActionRow icon="delete_forever" art="icon-delete" title={t('account.delete')} danger disabled={busy} onPress={confirmDelete} />
      </Group>
    </>
  );
}

function Stat({ tone, icon, value, label }: { tone: 'gold' | 'orange' | 'violet'; icon: string; value: string; label: string }) {
  const look = tint(tone);
  return (
    <View style={{ alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: look.bg }}>
      <Ms name={icon} fill color={look.fg} />
      <T k="num" color={look.fg}>
        {value}
      </T>
      <T k="tag" color={look.fg} center>
        {label}
      </T>
    </View>
  );
}
