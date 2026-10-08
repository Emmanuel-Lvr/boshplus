export const premiumPerks = [
  { icon: 'smart_toy', bg: 'rgba(61,90,254,0.1)', fg: '#183ce6', title: 'Unlimited AI Tutor', tag: '24/7 Socratic', text: 'Professor Ollie step-by-step guidance & deep syllabus dives' },
  { icon: 'document_scanner', bg: 'rgba(94,37,225,0.1)', fg: '#5e25e1', title: 'Instant Question Scanner', text: 'Snap any paper problem for an instant step-by-step solution' },
  { icon: 'timer', bg: 'rgba(186,26,26,0.1)', fg: '#ba1a1a', title: 'Full {path} Mock Exams', text: 'Realistic timed 3-hour strict exam simulations' },
  { icon: 'auto_stories', bg: 'rgba(253,199,58,0.2)', fg: '#775a00', title: 'Unlimited Practice Papers', text: 'A fresh exam-style paper for every subject, written from your syllabus' },
  { icon: 'cloud_off', bg: 'rgba(61,90,254,0.1)', fg: '#183ce6', title: 'Offline Mode Pro', text: 'Download all subjects, formulas & questions for zero-data prep' },
  { icon: 'query_stats', bg: 'rgba(119,72,250,0.2)', fg: '#5e25e1', title: 'Weakness Analytics & Study Planner', text: 'AI identifies low-scoring topics and schedules smart drill sets' },
  { icon: 'shield', bg: 'rgba(255,223,154,0.5)', fg: '#775a00', title: 'Permanent Streak Shield', text: 'Never lose your learning streak or XP during busy exam weeks' },
  { icon: 'military_tech', bg: '#e8e5ff', fg: '#444656', title: 'Verified Academic Certificate', text: 'Digital credential of completion to boost university admissions' },
];

export const planComparison = [
  { feature: 'Daily AI Queries', free: '10 / day', premium: 'Unlimited', infinite: true },
  { feature: 'Full Mock Exams', free: '1 / mo', premium: '50+ Papers' },
  { feature: 'Offline Saves', free: '3 Lessons', premium: '100% Library' },
  { feature: 'Scanner Snaps', free: '5 / day', premium: 'Unlimited', infinite: true },
];

export const plans = {
  yearly: {
    title: 'Yearly Full Pass',
    blurb: 'Billed annually at 24,000 XAF / year',
    price: '2,500',
    badge: '🔥 SAVE 40%',
    badgeNote: '(MOST POPULAR)',
    cta: 'Start 7-Day Free Trial',
    ctaIcon: 'arrow_forward',
    disclaimer: 'Then 24,000 XAF/year · Cancel anytime in 1 tap',
  },
  monthly: {
    title: 'Monthly Flex Pass',
    blurb: 'Flexible monthly prep, stop whenever',
    price: '4,000',
    cta: 'Activate Monthly Access',
    ctaIcon: 'bolt',
    disclaimer: '4,000 XAF billed monthly · Cancel anytime',
  },
};

export const paywallFeatures = [
  { icon: 'assignment', bg: '#3d5afe', fg: '#f1f0ff', title: '50+ Real {path} Timed Mocks', text: 'Accredited syllabi with strict countdown timers.' },
  { icon: 'insights', bg: '#5e25e1', fg: '#ffffff', title: 'Examiner Breakdown & Marking Guide', text: 'Step-by-step marking schemes and AI Socratic solution walk-throughs.' },
  { icon: 'wifi_off', bg: '#fdc73a', fg: '#6f5400', title: '100% Offline Mode', text: 'Practice without mobile bundles. Download once, revise uninterrupted.' },
];

/** Fills the `{path}` placeholder in marketing copy with the student's own path label (for example "HND"). */
export const forPath = (text: string, pathLabel: string) => text.replaceAll('{path}', pathLabel);
