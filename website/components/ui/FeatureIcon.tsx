import { IconCircle } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Img } from '@/components/ui/Img';
import type { Tone } from '@/content';

/**
 * The app's illustrated 3D icon for a feature (the same pictures as the app, in public/icons), chosen from the feature's
 * Material icon name and, where one name means two things, its title. Features with no picture yet keep the flat icon in
 * its tinted circle. The picture is decorative: the card's title says what it is.
 */
export function artFor(icon: string, title = ''): string | null {
  const t = title.toLowerCase();
  switch (icon) {
    case 'menu_book':
      return '/icons/quest-lesson.webp';
    case 'style':
      return '/icons/icon-review-cards.webp';
    case 'local_fire_department':
      return '/icons/badge-streak7.webp';
    case 'forum':
      return '/icons/more-community.webp';
    case 'timer':
      return '/icons/tool-study-room.webp';
    case 'calculate':
      return /tool|outil/.test(t) ? '/icons/more-study-tools.webp' : '/icons/tool-calculator.webp';
    case 'code':
      return '/icons/tool-code.webp';
    case 'workspace_premium':
      return /paper|sujet|épreuve/.test(t) ? '/icons/plan-paper.webp' : '/icons/more-premium.webp';
    case 'history_edu':
      return '/icons/plan-paper.webp';
    case 'quiz':
      return /daily|quotidien|du jour/.test(t) ? '/icons/icon-drill.webp' : '/icons/explore-quiz.webp';
    case 'auto_awesome':
      return '/icons/premium-papers.webp';
    case 'science':
      return '/icons/tool-periodic-table.webp';
    case 'straighten':
      return '/icons/tool-unit-converter.webp';
    case 'functions':
      return '/icons/tool-formulas.webp';
    case 'fact_check':
      return '/icons/scan-multiple.webp';
    case 'school':
      return /lesson|leçon|learn|apprendre/.test(t) ? '/icons/quest-lesson.webp' : '/icons/path-gce.webp';
    case 'psychology':
      return '/mascot/mascot-tutor-avatar.webp';
    case 'flag':
      return '/icons/alert-goal.webp';
    case 'schedule':
      return '/icons/quest-study-time.webp';
    case 'target':
      return '/icons/icon-syllabus.webp';
    case 'lightbulb':
      return '/icons/icon-explain.webp';
    case 'volume_up':
      return '/icons/icon-read-aloud.webp';
    case 'cloud_sync':
      return '/icons/icon-cloud-sync.webp';
    case 'notifications_active':
      return '/icons/icon-bell.webp';
    case 'widgets':
      return '/icons/icon-widget.webp';
    case 'translate':
      return '/icons/icon-languages.webp';
    case 'lock_open':
      return '/icons/icon-unlocked.webp';
    case 'verified_user':
    case 'shield':
      return '/icons/icon-safe.webp';
    case 'dns':
      return '/icons/icon-servers.webp';
    case 'smartphone':
      return '/icons/icon-mobile-money.webp';
    case 'account_balance':
      return '/icons/icon-bank.webp';
    case 'local_cafe':
      return '/icons/icon-coffee.webp';
    case 'mail':
      return '/icons/icon-mail.webp';
    case 'help':
      return '/icons/icon-help.webp';
    case 'chat':
      return '/icons/ask-type.webp';
    case 'document_scanner':
      return '/icons/ask-scan.webp';
    case 'mic':
      return '/icons/ask-voice.webp';
    case 'share':
      return '/icons/help-share.webp';
    case 'rate_review':
      return '/icons/help-feedback.webp';
    default:
      return null;
  }
}

export function FeatureIcon({ icon, title, tone, size = 52, iconSize, fill = true }: { icon: string; title?: string; tone?: Tone; size?: number; iconSize?: number; fill?: boolean }) {
  const art = artFor(icon, title);
  if (art) {
    // A little larger than the circle it replaces: the pictures have no background to fill the space.
    const px = Math.round(size * 1.15);
    return <Img src={art} width={px} height={px} alt="" className="shrink-0 object-contain" style={{ width: px, height: px }} />;
  }
  return (
    <IconCircle tone={tone} size={size}>
      <Icon name={icon} fill={fill} size={iconSize} />
    </IconCircle>
  );
}
