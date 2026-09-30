export const tutorContext = {
  course: 'GCE A-Level · Computer Science',
  topic: 'Recursion & OOP',
  mode: 'Socratic Mode',
};

export const tutorQuota = '8 of 10 free AI queries remaining today';

export const tutorChips = [
  { icon: 'assignment', color: '#183ce6', label: 'Give me an exam example', prompt: 'Give me a Cameroon GCE A-Level past exam question on this concept.' },
  { icon: 'quiz', color: '#5e25e1', label: 'Create a 3-question quiz', prompt: 'Create a 3-question quick quiz on base cases.' },
  { icon: 'translate', color: '#775a00', label: 'Explain in French / Pidgin', prompt: 'Can you explain recursion again in French or Pidgin English?' },
  { icon: 'style', color: '#2848ee', label: 'Make flashcards', prompt: 'Make flashcards for recursion concepts.' },
];

type Seg = { text: string; tone?: 'plain' | 'comment' | 'keyword' | 'fn' | 'string' };

export const tutorCode: { indent: number; segments: Seg[] }[] = [
  { indent: 0, segments: [{ text: 'def ', tone: 'keyword' }, { text: 'open_doll', tone: 'fn' }, { text: '(n):' }] },
  { indent: 1, segments: [{ text: 'if ', tone: 'keyword' }, { text: 'n == 1: ' }, { text: '# 🛑 BASE CASE: stop!', tone: 'comment' }] },
  { indent: 2, segments: [{ text: 'return ', tone: 'keyword' }, { text: '"Smallest doll found!"', tone: 'string' }] },
  { indent: 1, segments: [{ text: 'return ', tone: 'keyword' }, { text: 'open_doll(n - 1) ' }, { text: '# 🔄 RECURSIVE STEP', tone: 'comment' }] },
];

export const tutorCodeText = `def open_doll(n):
    if n == 1: # 🛑 BASE CASE: stop!
        return "Smallest doll found!"
    return open_doll(n - 1) # 🔄 RECURSIVE STEP`;
