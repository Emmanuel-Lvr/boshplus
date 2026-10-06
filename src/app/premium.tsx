import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Bounce, Glow } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { forPath, planComparison, plans, premiumPerks } from '@/data/premium';
import { useAcademicPath } from '@/store/academic';
import { colors, liftOnDark, shadowMd, shadowSm } from '@/theme';

type PlanId = 'yearly' | 'monthly';
type Purchase = 'idle' | 'pending' | 'done';

function PlanCard({ id, selected, onSelect }: { id: PlanId; selected: boolean; onSelect: () => void }) {
  const plan = plans[id];
  const yearly = id === 'yearly';
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onSelect} style={{ opacity: selected ? 1 : 0.85 }}>
      <View
        className="rounded-2xl p-space-md"
        style={{
          backgroundColor: selected ? '#f1f0ff' : colors['surface-container-lowest'],
          boxShadow: `0 4px 0 0 ${selected ? '#2741d9' : colors['surface-container-highest']}`,
        }}
      >
        {yearly && 'badge' in plan ? (
          <View className="absolute -top-3 right-4 flex-row items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5" style={{ boxShadow: shadowSm }}>
            <Text variant="label-sm" weight="900" className="text-on-secondary-container">
              {plan.badge}
            </Text>
            <Text variant="label-sm" className="text-on-secondary-container" style={{ fontSize: 10, opacity: 0.8 }}>
              {plan.badgeNote}
            </Text>
          </View>
        ) : null}
        <View className="flex-row items-start justify-between">
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-6 w-6 items-center justify-center rounded-full" style={{ backgroundColor: selected ? colors.primary : colors['surface-container-high'] }}>
              {selected ? <Icon name="check" size={16} color={colors['on-primary']} /> : null}
            </View>
            <View className="flex-1">
              <Text variant="headline-sm" style={{ color: selected && yearly ? colors.primary : colors['on-surface'] }}>
                {plan.title}
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {plan.blurb}
              </Text>
            </View>
          </View>
          <View className="items-end">
            <Text variant="stats-counter" style={{ color: selected && yearly ? colors.primary : colors['on-surface'] }}>
              {plan.price}
            </Text>
            <Text variant="label-sm" weight="500" className="text-on-surface-variant">
              XAF / mo
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function PayChip({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-lg bg-surface-container-lowest px-3 py-1.5" style={{ boxShadow: shadowSm }}>
      {children}
    </View>
  );
}

export default function PremiumScreen() {
  const pathLabel = pathInfo(useAcademicPath()).short;
  const router = useRouter();
  const [plan, setPlan] = useState<PlanId>('yearly');
  const [purchase, setPurchase] = useState<Purchase>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onCta = () => {
    if (purchase !== 'idle') return;
    setPurchase('pending');
    timer.current = setTimeout(() => setPurchase('done'), 1200);
  };

  const p = plans[plan];

  return (
    <Screen
      tabBar={false}
      headerPadding={16}
      header={
        <>
          <View className="flex-row items-center gap-space-sm">
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} className="h-11 w-11 items-center justify-center rounded-full">
              <Icon name="close" size={24} color={colors['on-surface-variant']} />
            </Pressable>
            <Image source={images.logo} contentFit="contain" style={{ height: 30, width: 30 }} />
            <Text variant="headline-sm" className="ml-space-xs tracking-tight">
              BoshPlus
            </Text>
          </View>
          <View className="h-8 w-8 items-center justify-center rounded-full bg-primary">
            <Icon name="person" size={18} color={colors['on-primary']} />
          </View>
        </>
      }
      bottomPad={24}
    >
      <View className="items-center px-margin pb-space-sm pt-space-md">
        <View className="mb-space-xs flex-row items-center gap-1.5 rounded-full bg-secondary-container/20 px-3 py-1" style={{ boxShadow: shadowSm }}>
          <Icon name="workspace_premium" size={16} color={colors.secondary} />
          <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-secondary">
            Top Tier Preparation
          </Text>
        </View>
        <Text variant="headline-lg-mobile" className="text-center tracking-tight">
          BoshPlus Premium 🚀
        </Text>
        <Text variant="body-md" className="mt-1 max-w-xs text-center text-on-surface-variant">
          Unlock your full academic potential and ace your {pathLabel} exams.
        </Text>
      </View>

      <View className="mt-space-sm gap-space-lg px-margin">
        <View className="overflow-hidden rounded-2xl p-space-lg" style={{ boxShadow: shadowMd }}>
          <LinearGradient
            colors={[colors['primary-container'], colors.primary, colors.tertiary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />
          <Glow color="rgba(253,199,58,0.2)" size={120} style={{ position: 'absolute', right: -40, bottom: -40 }} />
          <View className="flex-row items-center justify-between gap-space-md">
            <View className="min-w-0 flex-1">
              <View className="mb-2 flex-row items-center gap-1 self-start rounded-md px-2 py-0.5" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}>
                <Icon name="verified" size={14} color="#ffffff" />
                <Text variant="label-sm" className="uppercase text-white">
                  {' Official Exam Ready'}
                </Text>
              </View>
              <Text variant="headline-sm" className="text-white" style={{ lineHeight: 23 }}>
                Pass your {pathLabel} exams on the first attempt
              </Text>
              <Text variant="body-sm" className="mt-1 text-on-primary-container" style={{ opacity: 0.9 }}>
                Join 42,000+ top scorers across Cameroon & West Africa.
              </Text>
            </View>
            <View className="h-24 w-24 items-center justify-center">
              <View className="h-20 w-20 items-center justify-center rounded-full p-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}>
                <Image source={images.premium} contentFit="contain" style={{ width: '100%', height: '100%' }} />
              </View>
              <View className="absolute -right-1 -top-1">
                <Bounce>
                  <Icon name="hotel_class" size={24} color={colors['secondary-fixed']} />
                </Bounce>
              </View>
            </View>
          </View>
        </View>

        <View className="gap-space-sm">
          <View className="flex-row items-center justify-between px-1">
            <Text variant="headline-sm">Everything in Premium</Text>
            <Text variant="label-sm" weight="700" className="text-primary">
              8 PRO PERKS
            </Text>
          </View>
          <View className="gap-space-xs">
            {premiumPerks.map((perk) => (
              <Surface key={perk.title} elevation="sm" className="flex-row items-center gap-space-md rounded-xl bg-surface-container-lowest p-space-md">
                <View className="h-12 w-12 items-center justify-center rounded-xl" style={{ backgroundColor: perk.bg }}>
                  <Icon name={perk.icon} size={24} color={liftOnDark(perk.fg)} />
                </View>
                <View className="min-w-0 flex-1">
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text variant="label-lg">{forPath(perk.title, pathLabel)}</Text>
                    {perk.tag ? (
                      <View className="rounded px-1.5 py-0.5" style={{ backgroundColor: 'rgba(61,90,254,0.15)' }}>
                        <Text variant="label-sm" className="text-primary" style={{ fontSize: 10 }}>
                          {perk.tag}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                    {perk.text}
                  </Text>
                </View>
              </Surface>
            ))}
          </View>
        </View>

        <View className="gap-space-sm">
          <Text variant="headline-sm" className="px-1">
            Plan Comparison
          </Text>
          <Surface elevation="sm" className="gap-3 overflow-hidden rounded-2xl bg-surface-container-lowest p-space-md">
            <View className="flex-row gap-2 pb-2">
              <Text variant="label-md" className="text-on-surface-variant" style={{ flex: 5 }}>
                Feature
              </Text>
              <Text variant="label-md" className="text-center text-outline" style={{ flex: 3 }}>
                Free
              </Text>
              <Text variant="label-md" weight="800" className="text-center text-primary" style={{ flex: 4 }}>
                Premium
              </Text>
            </View>
            {planComparison.map((row, i) => (
              <View key={row.feature} className="flex-row items-center gap-2 rounded-lg px-1 py-2" style={{ backgroundColor: i % 2 === 0 ? 'rgba(245,242,255,0.4)' : undefined }}>
                <Text variant="body-sm" weight="600" numberOfLines={1} style={{ flex: 5 }}>
                  {row.feature}
                </Text>
                <Text variant="body-sm" className="text-center text-outline" style={{ flex: 3 }}>
                  {row.free}
                </Text>
                <View className="flex-row items-center justify-center gap-1" style={{ flex: 4 }}>
                  {row.infinite ? <Icon name="all_inclusive" size={16} color={colors.primary} /> : null}
                  <Text variant="body-sm" weight="800" className="text-primary">
                    {row.infinite ? ` ${row.premium}` : row.premium}
                  </Text>
                </View>
              </View>
            ))}
          </Surface>
        </View>

        <View className="gap-space-sm">
          <View className="flex-row items-center justify-between px-1">
            <Text variant="headline-sm">Choose Your Plan</Text>
            <View className="flex-row items-center gap-1">
              <Icon name="lock" size={16} color={colors.secondary} />
              <Text variant="body-sm" className="text-on-surface-variant">
                {' Cancel anytime'}
              </Text>
            </View>
          </View>
          <View className="gap-3">
            <PlanCard id="yearly" selected={plan === 'yearly'} onSelect={() => setPlan('yearly')} />
            <PlanCard id="monthly" selected={plan === 'monthly'} onSelect={() => setPlan('monthly')} />
          </View>
        </View>

        <View className="items-center gap-space-xs pt-1">
          <Text variant="label-sm" className="text-center uppercase tracking-wide text-on-surface-variant">
            Pay seamlessly with Mobile Money & Bank Cards
          </Text>
          <View className="flex-row flex-wrap items-center justify-center gap-2">
            <PayChip>
              <View className="h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: '#FFCC00' }}>
                <Text variant="label-sm" weight="900" style={{ fontSize: 10, color: '#000', letterSpacing: 0 }}>
                  M
                </Text>
              </View>
              <Text variant="label-sm" weight="700">
                MTN MoMo
              </Text>
            </PayChip>
            <PayChip>
              <View className="h-5 w-5 items-center justify-center rounded-full" style={{ backgroundColor: '#FF6600' }}>
                <Text variant="label-sm" weight="900" style={{ fontSize: 10, color: '#fff', letterSpacing: 0 }}>
                  OM
                </Text>
              </View>
              <Text variant="label-sm" weight="700">
                Orange Money
              </Text>
            </PayChip>
            <PayChip>
              <Icon name="credit_card" size={18} color={colors.primary} />
              <Text variant="label-sm" weight="700">
                Visa / MC
              </Text>
            </PayChip>
          </View>
        </View>

        <View className="gap-2 pt-2">
          <Pressable accessibilityRole="button" onPress={onCta} disabled={purchase !== 'idle'}>
            {({ pressed }) => (
              <View
                className="h-[54px] flex-row items-center justify-center gap-2 rounded-2xl"
                style={{
                  backgroundColor: purchase === 'done' ? '#22C55E' : colors.primary,
                  transform: [{ translateY: pressed ? 4 : 0 }],
                  boxShadow: pressed ? undefined : `0 4px 0 0 ${purchase === 'done' ? '#16A34A' : colors['on-primary-fixed-variant']}`,
                }}
              >
                {purchase === 'pending' ? (
                  <>
                    <ActivityIndicator color={colors['on-primary']} />
                    <Text variant="label-lg" className="text-on-primary">
                      Securing Your Pass...
                    </Text>
                  </>
                ) : purchase === 'done' ? (
                  <>
                    <Icon name="check_circle" size={22} color={colors['on-primary']} />
                    <Text variant="label-lg" className="text-on-primary">
                      Welcome to Premium! 🎉
                    </Text>
                  </>
                ) : (
                  <>
                    <Text variant="label-lg" className="text-on-primary">
                      {p.cta}
                    </Text>
                    <Icon name={p.ctaIcon} size={20} color={colors['on-primary']} />
                  </>
                )}
              </View>
            )}
          </Pressable>
          <Text variant="body-sm" weight="500" className="text-center text-on-surface-variant" style={{ fontSize: 12 }}>
            {p.disclaimer}
          </Text>
        </View>

        <View className="flex-row items-center justify-center gap-2 rounded-xl bg-surface-container p-3">
          <Icon name="verified_user" size={20} color={colors.secondary} />
          <Text variant="body-sm" weight="500" className="text-on-surface-variant">
            100% Zero-risk money-back guarantee within 14 days
          </Text>
        </View>

        <View className="flex-row flex-wrap items-center justify-center gap-x-4 gap-y-2 pb-6 pt-2">
          {['Restore Purchases', 'Terms of Service', 'Privacy Policy'].map((label, i) => (
            <View key={label} className="flex-row items-center gap-4">
              {i > 0 ? (
                <Text variant="label-sm" className="text-on-surface-variant">
                  •
                </Text>
              ) : null}
              <Text variant="label-sm" className="text-on-surface-variant">
                {label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}
