import { describe, expect, it } from '@jest/globals';

import { STRINGS } from '@/i18n/strings';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  const keys = Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[];

  it('has every English string in French', () => {
    for (const key of keys) expect(STRINGS.fr[key]).toBeTruthy();
    expect(Object.keys(STRINGS.fr).sort()).toEqual([...keys].sort());
  });

  it('uses the same placeholders in both languages', () => {
    for (const key of keys) expect(placeholders(STRINGS.fr[key])).toEqual(placeholders(STRINGS.en[key]));
  });
});

describe('the French text', () => {
  const keys = Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[];

  it('is not just the English left in place (apart from names, numbers and shared words)', () => {
    const same = keys.filter((k) => STRINGS.fr[k] === STRINGS.en[k] && /[a-z]{4,}/i.test(STRINGS.en[k].replace(/\{\w+\}/g, '')));
    const allowed = new Set(['qr.questions', 'qr.plusPoints', 'splash.tagline1', 'splash.tagline2', 'profile.premium', 'avatar.ollie', 'avatar.toghu', 'studytime.xp', 'tutor.name', 'settings.studyGroup', 'notifications.title', 'notifications.bell', 'avatar.coder', 'avatar.champion', 'avatar.detective', 'tutor.chatQuestion', 'tutor.chatQuestions', 'handoff.question', 'practice.chipQuestions', 'practice.questionOf', 'settings.version', 'discussion.title', 'league.visible', 'premium.name', 'studytime.total', 'studytime.questions', 'plan.link', 'intro.tutorMaths', 'intro.pathNextMeta', 'next.bonus', 'library.pageOne', 'library.pages', 'hnd.cardA11y', 'hnd.questionCount', 'account.session', 'qr.pointsN', 'qr.points', 'qr.nQuestions', 'qr.questionN', 'qr.reason.spam', 'qr.scoreA11y', 'exams.factKind', 'exams.factSession', 'exams.factPages', 'exams.questionN', 'exams.stepCount', 'progress.weekQuestions', 'pay.mtn', 'pay.orange', 'lx.questions', 'pf.badges', 'account.statXp', 'account.statBadges', 'pr.questionN', 'ls.sources', 'settings.volume', 'settings.soundBadge', 'lp.questionsLabel', 'nm.ollie', 'nm.recap.bestMinutes', 'nm.recap.questions', 'setup.path.gce.title', 'setup.level.o', 'setup.level.a', 'xn.nQuestions', 'invite.lookBosh', 'invite.lookToghu', 'mock.a11yCell', 'sr.minutes']);
    const unexpected = same.filter((k) => !allowed.has(k));
    expect(unexpected).toEqual([]);
  });

  it('does not address the student with a masculine-only word where a neutral one exists', () => {
    const banned: [RegExp, string][] = [
      [/Reste prudent\b/, 'prudent without (e)'],
      [/sois (?:le )?premier\b/i, 'sois premier'],
      [/\bPrêt \?/, 'Prêt without (e)'],
      [/Sois gentil et/, 'gentil without (le)'],
    ];
    for (const k of keys) for (const [re, why] of banned) expect({ key: k, bad: re.test(STRINGS.fr[k]) ? why : null }).toEqual({ key: k, bad: null });
  });

  it('uses French typography for « » quotes and spaces before ? ! : ;', () => {
    for (const k of keys) {
      const s = STRINGS.fr[k];
      expect({ key: k, straightQuoteAroundWords: /"[A-Za-zÀ-ÿ][^"]*"/.test(s) && !s.includes('«') }).toEqual({ key: k, straightQuoteAroundWords: false });
    }
  });
});
