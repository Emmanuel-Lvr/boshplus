import { describe, expect, it } from '@jest/globals';

import { LEGAL, PRIVACY, TERMS, type LegalDocument } from '@/legal/documents';
import { STRINGS } from '@/i18n/strings';

const allText = (doc: LegalDocument) => [...doc.intro, ...doc.sections.flatMap((s) => [s.heading, ...(s.paragraphs ?? []), ...(s.bullets ?? [])])].join('\n');

describe('the Privacy Policy and Terms of Service', () => {
  it.each([
    ['Privacy Policy', PRIVACY],
    ['Terms of Service', TERMS],
  ])('%s has no empty sections and no leftover placeholders', (_name, doc) => {
    expect(doc.title.length).toBeGreaterThan(0);
    expect(doc.intro.length).toBeGreaterThan(0);
    for (const section of doc.sections) {
      expect(section.heading.trim().length).toBeGreaterThan(0);
      expect((section.paragraphs?.length ?? 0) + (section.bullets?.length ?? 0)).toBeGreaterThan(0);
    }
    expect(allText(doc)).not.toMatch(/TODO|TBD|lorem|\[[A-Z ]+\]|undefined|\{\w+\}/i);
  });

  it('gives a way to contact the operator, the minimum age and the date, in both documents', () => {
    for (const doc of [PRIVACY, TERMS]) {
      const text = allText(doc);
      expect(text).toContain(LEGAL.contactEmail);
      expect(text).toContain(String(LEGAL.minAge));
    }
    expect(LEGAL.updated).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(LEGAL.contactEmail).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  });

  it('names every outside service the app really sends data to, and the choices that control them', () => {
    const text = allText(PRIVACY);
    for (const service of ['Clerk', 'Supabase', 'Google', 'PostHog']) expect(text).toContain(service);
    // The switches and buttons the policy points to must exist under those names in the app.
    expect(text).toContain('Back up my chats');
    expect(text).toContain('Share anonymous usage statistics');
    expect(STRINGS.en['settings.analytics']).toBe('Share anonymous usage statistics');
    expect(text).toContain('Delete my account');
    // Where the policy says to find things: Settings → Your account, and Settings → AI & privacy.
    expect(text).toContain(`${STRINGS.en['settings.screenTitle']} → Your account`);
    expect(text).toContain(`${STRINGS.en['settings.screenTitle']} → ${STRINGS.en['settings.sectionAi']}`);
    expect(text).not.toMatch(/Profile →/);
  });

  it('says that reminders are off until switched on, and stay on the phone', () => {
    const text = allText(PRIVACY);
    expect(text).toContain(`${STRINGS.en['settings.screenTitle']} → ${STRINGS.en['settings.sectionStudy']}`);
    expect(text).toMatch(/Study reminders and streak alerts are off until you switch them on/);
    expect(text).toMatch(/we do not receive anything about them/);
    expect(STRINGS.en['settings.reminder']).toBe('Study reminder');
    expect(STRINGS.en['settings.streakAlert']).toBe('Streak alert');
  });

  it('says what happens to the data when the account is deleted, and that the student can do it in the app', () => {
    const text = allText(PRIVACY);
    expect(text).toMatch(/Delete my account/);
    expect(text).toMatch(/erases everything we hold/);
    expect(text).toMatch(/do not sell it and we do not show advertising/);
  });

  it('has titles for the two links in Profile in both languages', () => {
    for (const language of ['en', 'fr'] as const) {
      expect(STRINGS[language]['settings.privacyPolicy'].length).toBeGreaterThan(0);
      expect(STRINGS[language]['settings.terms'].length).toBeGreaterThan(0);
    }
  });
});
