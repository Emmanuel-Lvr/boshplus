/**
 * The Privacy Policy and Terms of Service shown inside the app (Profile → Settings → About, and the links on the
 * sign-up screen). Every statement here describes what the app and its server really do today; src/__tests__/legal.test.ts
 * checks the facts that are easy to get out of step. When a feature changes what is collected or who receives it (payments,
 * a new AI provider, new analytics), change the text here in the same commit and move `LEGAL.updated` forward.
 */

export const LEGAL = {
  operator: 'BoshPlus',
  contactEmail: 'emmanuche4569@gmail.com',
  /** The youngest student we allow. */
  minAge: 13,
  /** Shown at the top of both documents. */
  updated: '27 October 2026',
} as const;

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  intro: string[];
  sections: LegalSection[];
}

export const PRIVACY: LegalDocument = {
  title: 'Privacy Policy',
  intro: [
    `This policy explains what ${LEGAL.operator} collects when you use the app, why, who else receives it, and the choices you have. We have tried to keep it short and in plain words.`,
    `${LEGAL.operator} is a study app for exam students. You must be at least ${LEGAL.minAge} to use it. If you are under 18, please ask a parent or teacher to read this with you.`,
  ],
  sections: [
    {
      heading: 'Who we are',
      paragraphs: [`${LEGAL.operator} ("we", "us") runs the app and its server. We are an independent project and are not yet a registered company. To reach us about your data, write to ${LEGAL.contactEmail}.`],
    },
    {
      heading: 'What we collect',
      bullets: [
        'Your account: your email address and a password. Sign-in is handled by a service called Clerk. We never see or store your password.',
        'Your name: only the first name you type when you create your account.',
        'Your study profile: your exam path and subjects.',
        'Your progress: XP, streak, lessons finished, quiz and past-paper scores, the questions you got wrong, and how active you were each day.',
        'Your Premium status: whether you have BoshPlus Premium and when it ends, kept with your account.',
        'Past papers you download: which paper and when, kept with your account to stop abuse of the library. The papers themselves are kept on your phone until you delete them or sign out.',
        'Your settings: language, tutor mode, read-aloud voice, sounds and tips.',
        'What you post in the Community forum: the questions and replies you write, which course and topic they belong to, and the likes and reports you make. Other students on your course see your posts with your first name and your level beside them, never your email address.',
        'Study rooms, only if you start or join one: your first name and your level are shown to the other students in the same room, together with whether you are there and the cheer you last sent. Students in a room can see only that. A room can be joined only with its code and holds at most 8 students. There is no chat and nothing you can type to each other.',
        'The Weekly League, only if you join it: your first name, your level and the XP you earned this week are shown to other students on your course. You are not listed unless you choose to join, and you can leave any time from the League screen.',
        'Your AI chats and scan history: saved on your phone. They go to your account only if you turn on "Back up my chats" in Settings. It is off unless you switch it on.',
        'What you send to the AI: the questions you type, the photos you scan, the voice notes you record and the forum posts you write (the AI reads each post once, to check it is safe, before it appears). If you use the natural read-aloud voice, the text of the answer is sent as well, so that audio can be made.',
        'Technical information: your IP address and a random number that identifies your installation of the app. We use them only to stop abuse, by counting how many requests are made. These counters expire within a day.',
        'Usage statistics: only if you switch on "Share anonymous usage statistics". They record which features are used, never your questions, photos or name.',
      ],
    },
    {
      heading: 'Why we use it',
      paragraphs: ['We use your data only for these reasons. We do not sell it and we do not show advertising.'],
      bullets: [
        'To give you an account and keep your progress safe, so it follows you to a new phone.',
        'To answer your questions with the AI tutor, scanner and voice features.',
        'To protect the app from abuse and keep costs under control.',
        'If you allow it, to learn which features students use so we can improve them.',
      ],
    },
    {
      heading: 'Who receives your data',
      paragraphs: ['We use a few companies to run the app, and each one only gets what it needs. They may process data in countries other than yours, and we will share data if the law requires it.'],
      bullets: [
        'Clerk: signs you in and holds your email address.',
        'Supabase: the database where your profile, progress, mistakes, settings and (if you chose) chats are stored.',
        "Google (Gemini AI): receives your questions, photos, voice notes, forum posts and answers to read aloud, to produce a reply or to check a post. Google handles that content under its own terms and privacy policy. Please do not include your name, phone number or other personal details in what you send. If we move to a different AI provider, we will update this policy.",
        'Our hosting provider: runs our server and may keep standard server logs, such as the time and IP address of a request, for a short time for security.',
        'jsDelivr (a public download network): when you first run Python, C or C++, or SQL in BoshPlus Codes, your phone downloads the matching program from it (about 12 MB for Python, 0.6 MB each for C/C++ and SQL), and keeps it. Like any download, it can see your phone\'s IP address and which file was asked for. The code you write is never sent anywhere: it runs on your phone.',
        'PostHog: only if you switch on usage statistics.',
      ],
    },
    {
      heading: 'What our server keeps',
      paragraphs: [
        'Our server passes your questions, photos and voice notes to the AI provider and returns the answer. It does not save them. Forum posts and replies are saved in our database so other students can read them, and stay until you delete them or delete your account. A study room is kept only while students are using it: it is removed when the last student leaves, or after 12 hours with nobody in it. A post that several students report is hidden from the forum, and we may keep it for review. Your account data in the database is kept until you delete your account. Photos and voice notes are not stored in your account.',
      ],
    },
    {
      heading: 'Your choices',
      bullets: [
        'Delete your account: Settings → Your account → Delete my account. This erases everything we hold about you in our database, including your forum posts, replies and likes, your place in the Weekly League and your study room, and removes your login.',
        'Leave the Weekly League: Community → Weekly League → tap "Visible". You disappear from the board straight away. Your progress is not affected.',
        'Delete a forum post or reply of yours at any time, from the post itself (the ⋯ button).',
        'Back up my chats: switch it off in Settings and your backed-up chats are deleted from our database.',
        'Delete AI chats and scans from this phone: Settings → AI & privacy.',
        'AI features, usage statistics and the natural voice can each be switched off in Settings.',
        'Study reminders and streak alerts are off until you switch them on in Settings → Study. They are set up on your phone only: we do not receive anything about them.',
        `See, correct or ask us to delete your data: write to ${LEGAL.contactEmail}. If the app cannot remove your login automatically, we will remove it for you.`,
      ],
    },
    {
      heading: 'Children',
      paragraphs: [
        `${LEGAL.operator} is for students aged ${LEGAL.minAge} and over. We do not knowingly collect data from anyone younger. If you think a child under ${LEGAL.minAge} has an account, write to ${LEGAL.contactEmail} and we will delete it.`,
      ],
    },
    {
      heading: 'Security',
      paragraphs: [
        'Data travels between the app and our server over encrypted connections. Our database can only be reached by our own server, which checks who you are before it returns anything, and it only ever returns your own data. No service is perfectly secure, so please choose a strong password and keep it private.',
      ],
    },
    {
      heading: 'Changes to this policy',
      paragraphs: ['If we change what we collect or who receives it, we will update this page and its date, and tell you in the app if the change matters to you.'],
    },
    {
      heading: 'Contact',
      paragraphs: [`Questions about your privacy: ${LEGAL.contactEmail}.`],
    },
  ],
};

export const TERMS: LegalDocument = {
  title: 'Terms of Service',
  intro: [`These terms are the rules for using ${LEGAL.operator}. By creating an account or using the app you agree to them. If you do not agree, please do not use the app.`],
  sections: [
    {
      heading: 'Who can use the app',
      paragraphs: [`You must be at least ${LEGAL.minAge}. If you are under 18, make sure a parent, guardian or teacher is happy for you to use it.`],
    },
    {
      heading: 'Your account',
      bullets: [
        'Give a real email address and keep your password private. You are responsible for what happens under your account.',
        'One account is for one person.',
        'You can delete your account at any time in Settings → Your account.',
      ],
    },
    {
      heading: 'Using the app properly',
      paragraphs: ['Please do not:'],
      bullets: [
        'try to get around the limits, break the app or its server, or access anyone else’s data;',
        'send the AI tutor anything unlawful, abusive or harmful, or other people’s personal details;',
        'copy, resell or scrape the app’s lessons, questions or answers;',
        'use the app to cheat in an exam.',
      ],
    },
    {
      heading: 'The community forum',
      paragraphs: ['The forum is a place for students on the same course to help each other. By posting you agree to:'],
      bullets: [
        'be kind: no insults, bullying, hate, threats or sexual content;',
        'keep personal details out: no phone numbers, email addresses, links or social media accounts, yours or anyone else’s;',
        'never buy, sell or share leaked exam papers or answers;',
        'post only your own words and questions about your studies.',
        'Every post and reply is checked by software before it appears, and other students can report it. We may hide or delete content, and close accounts that break these rules. Answers from other students can be wrong, so check anything important with your textbook or teacher. If something upsets you, tell a parent or teacher, and write to us at the contact address below.',
      ],
    },
    {
      heading: 'The AI tutor',
      paragraphs: [
        'Answers from Professor Ollie and the other AI features are produced by a computer. They can be wrong or incomplete. Use them to help you learn, and check anything important with your textbook or teacher. They are not professional advice.',
      ],
    },
    {
      heading: 'Not connected to exam boards',
      paragraphs: [`${LEGAL.operator} is an independent study app. It is not run, endorsed or approved by any exam board, and we cannot promise any particular grade.`],
    },
    {
      heading: 'Our content and yours',
      paragraphs: [
        `The app, its lessons, designs and software belong to ${LEGAL.operator} or its licensors. You get a personal, non-transferable right to use them while following these terms. What you send to the app stays yours. You allow us to process it only to run the features you use, as the Privacy Policy describes.`,
      ],
    },
    {
      heading: 'Availability and changes',
      paragraphs: [
        'We work to keep the app running, but it may be unavailable at times, and we may change or remove features. If we add paid plans, we will tell you clearly what they cost before you pay.',
      ],
    },
    {
      heading: 'Ending your use',
      paragraphs: ['You can stop using the app and delete your account whenever you like. We may suspend or close an account that breaks these terms or abuses the app.'],
    },
    {
      heading: 'Our responsibility',
      paragraphs: [
        'The app is provided as it is. To the extent the law allows, we are not responsible for losses that come from using it, such as missed marks or lost study time. Nothing in these terms limits any right you have by law that cannot be limited.',
      ],
    },
    {
      heading: 'Changes to these terms',
      paragraphs: ['We may update these terms. If a change matters to you, we will tell you in the app. Using the app after a change means you accept it.'],
    },
    {
      heading: 'Contact',
      paragraphs: [`Questions about these terms: ${LEGAL.contactEmail}.`],
    },
  ],
};
