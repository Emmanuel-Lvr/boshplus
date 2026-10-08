import { View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import type { Resume } from '@/data/home';
import { colors, inkOnSurface } from '@/theme';

/** A course accent such as `#00BCD4` at a given opacity, for the tinted chips. */
const tint = (hex: string, alpha: string) => (/^#[0-9a-fA-F]{6}$/.test(hex) ? `${hex}${alpha}` : 'rgba(61,90,254,0.12)');

export interface StoryQuestCardProps {
  resume: Resume;
  /** Label of the button; a finished course says "Browse", a paper not yet started says "Start". */
  ctaLabel: string;
  onPress: () => void;
}

/** The lesson (or paper) the student is up to: what it is, how far along, Ollie's tip for it, and the way back in. */
export function StoryQuestCard({ resume, ctaLabel, onPress }: StoryQuestCardProps) {
  const ink = inkOnSurface(resume.tintText);
  return (
    <Card className="gap-3 overflow-hidden p-space-md">
      <View className="absolute bottom-0 left-0 top-0 w-1.5" style={{ backgroundColor: resume.accent }} />
      <View className="flex-row items-center justify-between gap-2 pl-1">
        <View className="min-w-0 shrink">
          <Pill
            icon={resume.icon}
            iconColor={ink}
            label={resume.subjectLabel}
            weight="900"
            uppercase
            className="gap-1.5 rounded-full px-2.5 py-1"
            textStyle={{ color: ink }}
            textClassName=""
          />
        </View>
        <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: tint(resume.accent, '24') }}>
          <Text variant="label-md" weight="800" style={{ color: ink }}>
            {`${resume.progress}% Done`}
          </Text>
        </View>
      </View>
      <View className="gap-0.5 pl-1">
        <Text variant="headline-md" weight="800">
          {resume.title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {resume.subtitle}
        </Text>
      </View>
      {resume.tip ? (
        <View className="flex-row items-start gap-2.5 rounded-2xl bg-surface-container-low px-3 py-2.5" style={{ borderWidth: 1.5, borderColor: colors['surface-variant'] }}>
          <Icon name="emoji_objects" size={22} color={colors.tertiary} />
          <Text variant="body-sm" weight="700" numberOfLines={3} className="min-w-0 flex-1">
            {`Ollie's Tip: ${resume.tip}`}
          </Text>
        </View>
      ) : null}
      <View className="pl-1">
        <ProgressBar value={resume.progress} height={10} color={resume.accent} />
      </View>
      <View className="flex-row items-center justify-between gap-3 pl-1 pt-1">
        <View className="flex-row items-center gap-1.5">
          <Icon name="timer" size={20} color={ink} />
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            {`~${resume.minutesLeft} mins left`}
          </Text>
        </View>
        <TactileButton label={ctaLabel} tone="pill" size="sm" fullWidth={false} labelWeight="800" trailingIcon="play_arrow" onPress={onPress} />
      </View>
    </Card>
  );
}
