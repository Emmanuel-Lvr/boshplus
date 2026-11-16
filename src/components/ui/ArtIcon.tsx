import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

/**
 * The illustrated icons (glossy 3D pictures on a transparent background, the same style as the subject pictures). Prompts
 * and file names: docs/icon-image-prompts.md. Shown where a plain icon used to be, with no coloured tile behind them.
 */
export const ICON_ART = {
  'daily-trial': require('../../../assets/images/icons/icon-daily-trial.webp'),
  'review-cards': require('../../../assets/images/icons/icon-review-cards.webp'),
  mistakes: require('../../../assets/images/icons/icon-mistakes.webp'),
  drill: require('../../../assets/images/icons/icon-drill.webp'),
  calculator: require('../../../assets/images/icons/tool-calculator.webp'),
  'periodic-table': require('../../../assets/images/icons/tool-periodic-table.webp'),
  'unit-converter': require('../../../assets/images/icons/tool-unit-converter.webp'),
  formulas: require('../../../assets/images/icons/tool-formulas.webp'),
  graph: require('../../../assets/images/icons/tool-graph.webp'),
  chemistry: require('../../../assets/images/icons/tool-chemistry.webp'),
  code: require('../../../assets/images/icons/tool-code.webp'),
  room: require('../../../assets/images/icons/tool-study-room.webp'),
  community: require('../../../assets/images/icons/more-community.webp'),
  'study-tools': require('../../../assets/images/icons/more-study-tools.webp'),
  explore: require('../../../assets/images/icons/more-explore.webp'),
  'study-plan': require('../../../assets/images/icons/more-study-plan.webp'),
  premium: require('../../../assets/images/icons/more-premium.webp'),
  streak7: require('../../../assets/images/icons/badge-streak7.webp'),
  solved100: require('../../../assets/images/icons/badge-solved100.webp'),
  lesson1: require('../../../assets/images/icons/badge-lesson1.webp'),
  quizmaster: require('../../../assets/images/icons/badge-quizmaster.webp'),
  'quest-lesson': require('../../../assets/images/icons/quest-lesson.webp'),
  'quest-questions': require('../../../assets/images/icons/quest-questions.webp'),
  'quest-minutes': require('../../../assets/images/icons/quest-study-time.webp'),
  'quest-done': require('../../../assets/images/icons/quest-done.webp'),
  'exam-countdown': require('../../../assets/images/icons/icon-exam-countdown.webp'),
  'scan-single': require('../../../assets/images/icons/scan-single.webp'),
  'path-gce': require('../../../assets/images/icons/path-gce.webp'),
  'path-hnd': require('../../../assets/images/icons/path-hnd.webp'),
  'path-bts': require('../../../assets/images/icons/path-bts.webp'),
  /** The BoshPlus mark (owl with cap and book), for rows about the app itself. */
  logo: require('../../../assets/images/logo.webp'),
  'icon-syllabus': require('../../../assets/images/icons/icon-syllabus.webp'),
  'icon-explain': require('../../../assets/images/icons/icon-explain.webp'),
  'icon-read-aloud': require('../../../assets/images/icons/icon-read-aloud.webp'),
  'icon-saved': require('../../../assets/images/icons/icon-saved.webp'),
  'icon-cloud-sync': require('../../../assets/images/icons/icon-cloud-sync.webp'),
  'icon-bell': require('../../../assets/images/icons/icon-bell.webp'),
  'icon-widget': require('../../../assets/images/icons/icon-widget.webp'),
  'icon-languages': require('../../../assets/images/icons/icon-languages.webp'),
  'icon-unlocked': require('../../../assets/images/icons/icon-unlocked.webp'),
  'icon-safe': require('../../../assets/images/icons/icon-safe.webp'),
  'icon-terms': require('../../../assets/images/icons/icon-terms.webp'),
  'icon-quick-room': require('../../../assets/images/icons/icon-quick-room.webp'),
  'icon-servers': require('../../../assets/images/icons/icon-servers.webp'),
  'icon-mobile-money': require('../../../assets/images/icons/icon-mobile-money.webp'),
  'icon-bank': require('../../../assets/images/icons/icon-bank.webp'),
  'icon-coffee': require('../../../assets/images/icons/icon-coffee.webp'),
  'icon-mail': require('../../../assets/images/icons/icon-mail.webp'),
  'icon-help': require('../../../assets/images/icons/icon-help.webp'),
  'explore-library': require('../../../assets/images/icons/explore-library.webp'),
  'explore-research': require('../../../assets/images/icons/explore-research.webp'),
  'explore-dictionary': require('../../../assets/images/icons/explore-dictionary.webp'),
  'explore-maths': require('../../../assets/images/icons/explore-maths.webp'),
  'explore-quiz': require('../../../assets/images/icons/explore-quiz.webp'),
  'explore-world': require('../../../assets/images/icons/explore-world.webp'),
  'explore-science': require('../../../assets/images/icons/explore-science.webp'),
  'room-create': require('../../../assets/images/icons/room-create.webp'),
  'room-join': require('../../../assets/images/icons/room-join.webp'),
  'stage-preparing': require('../../../assets/images/icons/stage-preparing.webp'),
  'stage-retaking': require('../../../assets/images/icons/stage-retaking.webp'),
  'stage-starting': require('../../../assets/images/icons/stage-starting.webp'),
  'stage-completed': require('../../../assets/images/icons/stage-completed.webp'),
  'alert-reply': require('../../../assets/images/icons/alert-reply.webp'),
  'alert-answer': require('../../../assets/images/icons/alert-answer.webp'),
  'alert-like': require('../../../assets/images/icons/alert-like.webp'),
  'alert-announcement': require('../../../assets/images/icons/alert-announcement.webp'),
  'alert-goal': require('../../../assets/images/icons/alert-goal.webp'),
  'alert-league': require('../../../assets/images/icons/alert-league.webp'),
  'plan-lesson': require('../../../assets/images/icons/plan-lesson.webp'),
  'plan-catchup': require('../../../assets/images/icons/plan-catchup.webp'),
  'plan-paper': require('../../../assets/images/icons/plan-paper.webp'),
  'plan-exam': require('../../../assets/images/icons/plan-exam.webp'),
  'premium-papers': require('../../../assets/images/icons/premium-papers.webp'),
  'premium-download': require('../../../assets/images/icons/premium-download.webp'),
} as const;

export type ArtName = keyof typeof ICON_ART;

export const hasArt = (name: string): name is ArtName => name in ICON_ART;

/** One illustrated icon, `size` points square. Decorative: the label next to it says what it is. */
export function ArtIcon({ name, size = 44, style }: { name: ArtName; size?: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={ICON_ART[name]} contentFit="contain" style={[{ width: size, height: size, flexShrink: 0 }, style]} accessibilityIgnoresInvertColors accessible={false} />;
}
