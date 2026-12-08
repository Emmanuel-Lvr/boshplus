import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

import { CommunityError } from '@/community/api';
import { Icon } from '@/components/ui/Icon';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { failureKey, payApi, type PayApi } from '@/premium/pay';
import { refreshPremium } from '@/premium/refresh';
import { usePremiumStore } from '@/premium/store';
import { colors, FONT_SCALE_CAP } from '@/theme';

type Network = 'mtn' | 'orange';
type Phase =
  | { kind: 'form'; error?: string }
  | { kind: 'starting' }
  | { kind: 'waiting'; depositId: string; since: number }
  | { kind: 'done' }
  | { kind: 'failed'; message: string };

/** How often the app asks whether the payment went through, and when it suggests the student looks at their phone. */
const POLL_MS = 4000;
const NUDGE_MS = 90_000;
const STOP_MS = 5 * 60_000;

/** Cameroon mobile numbers: 9 digits starting with 6 (an optional +237 / 237 in front). */
export const looksLikeCameroonMobile = (v: string) => /^(?:\+?237|00237)?6\d{8}$/.test(v.replace(/[\s.-]/g, ''));

const spaced = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/**
 * Pay for Premium with MTN Mobile Money or Orange Money. The price comes from our server; the student picks the network,
 * types the number and approves the prompt on their phone. Premium switches on only when our server has heard from pawaPay
 * that the money arrived.
 */
export function MomoPay({ amount, days, api = payApi }: { amount: number; days: number; api?: PayApi }) {
  const t = useT();
  const [network, setNetwork] = useState<Network>('mtn');
  const [phone, setPhone] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  const [now, setNow] = useState(() => Date.now());
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const networkName = network === 'mtn' ? t('pay.mtn') : t('pay.orange');

  async function pay() {
    if (!looksLikeCameroonMobile(phone)) {
      setPhase({ kind: 'form', error: t('pay.badPhone') });
      return;
    }
    setPhase({ kind: 'starting' });
    try {
      const { depositId } = await api.start(phone, network);
      if (alive.current) setPhase({ kind: 'waiting', depositId, since: Date.now() });
    } catch (e) {
      if (!alive.current) return;
      const code = e instanceof CommunityError ? e.code : 'server';
      const message =
        code === 'bad_phone' ? t('pay.badPhone') : code === 'offline' ? t('pay.offline') : code === 'slow_down' || code === 'rate_limited' ? t('pay.busy') : code === 'rejected' ? t('pay.fail.other') : t('pay.error');
      setPhase({ kind: 'form', error: message });
    }
  }

  // While waiting: ask every few seconds, stop after a few minutes (the student can ask again).
  const depositId = phase.kind === 'waiting' ? phase.depositId : null;
  const since = phase.kind === 'waiting' ? phase.since : 0;
  useEffect(() => {
    if (!depositId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (stopped) return;
      setNow(Date.now());
      try {
        const result = await api.check(depositId);
        if (stopped) return;
        if (result.status === 'completed') {
          if (result.premium) usePremiumStore.getState().setFromServer(result.premium);
          else void refreshPremium();
          setPhase({ kind: 'done' });
          return;
        }
        if (result.status === 'failed') {
          setPhase({ kind: 'failed', message: t(failureKey(result.reason) as any) });
          return;
        }
      } catch {
        // No signal for a moment: keep waiting, the payment is decided on the server either way.
      }
      if (Date.now() - since < STOP_MS) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [api, depositId, since, t]);

  if (phase.kind === 'done') {
    return (
      <Surface elevation="sm" className="gap-1.5 rounded-2xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 2, borderColor: '#34d399' }}>
        <View className="flex-row items-center gap-2">
          <Icon name="check_circle" size={22} color={colors.primary} />
          <Text variant="headline-sm">{t('pay.doneTitle')}</Text>
        </View>
        <Text variant="body-md" className="text-on-surface-variant">
          {t('pay.doneBody')}
        </Text>
      </Surface>
    );
  }

  if (phase.kind === 'waiting') {
    const waited = now - phase.since;
    return (
      <Surface elevation="sm" className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md">
        <View className="flex-row items-center gap-2">
          <Icon name="mobile" size={22} color={colors.primary} />
          <Text variant="headline-sm">{t('pay.approveTitle')}</Text>
        </View>
        <Text variant="body-md" className="text-on-surface-variant">
          {t('pay.approveBody', { network: networkName, phone: phone.trim() })}
        </Text>
        <View className="flex-row items-center gap-2 py-1">
          <ActivityIndicator color={colors.primary} />
          <Text variant="body-sm" className="text-on-surface-variant">
            {t('pay.checking', { network: networkName })}
          </Text>
        </View>
        {waited > NUDGE_MS ? (
          <>
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('pay.stillWaiting')}
            </Text>
            <TactileButton label={t('pay.retry')} tone="outline" size="md" onPress={() => setPhase({ kind: 'form' })} />
          </>
        ) : null}
      </Surface>
    );
  }

  if (phase.kind === 'failed') {
    return (
      <Surface elevation="sm" className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md">
        <View className="flex-row items-center gap-2">
          <Icon name="error" size={22} color={colors.error} />
          <Text variant="headline-sm">{t('pay.failTitle')}</Text>
        </View>
        <Text variant="body-md" className="text-on-surface-variant">
          {phase.message}
        </Text>
        <TactileButton label={t('pay.retry')} size="md" onPress={() => setPhase({ kind: 'form' })} />
      </Surface>
    );
  }

  const busy = phase.kind === 'starting';
  const error = phase.kind === 'form' ? phase.error : undefined;
  return (
    <Surface elevation="sm" className="gap-space-md rounded-2xl bg-surface-container-lowest p-space-md">
      <View className="gap-1">
        <Text variant="headline-sm">{t('pay.title')}</Text>
        <Text variant="label-lg">{t('pay.price', { amount: spaced(amount), days })}</Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {t('pay.once')}
        </Text>
      </View>

      <View className="gap-2">
        <Text variant="label-md" className="text-on-surface-variant">
          {t('pay.network')}
        </Text>
        <View className="flex-row gap-2" accessibilityRole="radiogroup">
          {(['mtn', 'orange'] as const).map((n) => {
            const on = network === n;
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: busy }}
                disabled={busy}
                onPress={() => setNetwork(n)}
                className="min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl px-3"
                style={{ borderWidth: 2, borderColor: on ? colors['primary-container'] : colors['outline-variant'], backgroundColor: on ? colors['primary-fixed'] : colors['surface-container-lowest'] }}
              >
                <View className="h-3 w-3 rounded-full" style={{ backgroundColor: n === 'mtn' ? '#ffcb05' : '#ff7900' }} />
                <Text variant="label-lg">{n === 'mtn' ? t('pay.mtn') : t('pay.orange')}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="gap-2">
        <Text variant="label-md" className="text-on-surface-variant" nativeID="momo-phone-label">
          {t('pay.phone')}
        </Text>
        <TextInput
          maxFontSizeMultiplier={FONT_SCALE_CAP.input}
          accessibilityLabelledBy="momo-phone-label"
          accessibilityLabel={t('pay.phone')}
          value={phone}
          onChangeText={(v) => {
            setPhone(v);
            if (error) setPhase({ kind: 'form' });
          }}
          editable={!busy}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          maxLength={20}
          placeholder={t('pay.phoneHint')}
          placeholderTextColor={colors.outline}
          className="h-12 rounded-xl px-4 text-on-surface"
          style={{ borderWidth: 2, borderColor: error ? colors.error : colors['outline-variant'], fontFamily: 'NunitoSans_600SemiBold', fontSize: 16 }}
        />
        {error ? (
          <Text variant="body-sm" accessibilityRole="alert" style={{ color: colors.error }}>
            {error}
          </Text>
        ) : null}
      </View>

      <TactileButton label={busy ? t('pay.starting') : t('pay.button', { amount: spaced(amount) })} disabled={busy} onPress={pay} trailingIcon={busy ? undefined : 'lock'} />
      <Text variant="body-sm" className="text-center text-on-surface-variant">
        {t('pay.secure')}
      </Text>
    </Surface>
  );
}
