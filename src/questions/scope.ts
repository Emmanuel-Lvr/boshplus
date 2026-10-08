/**
 * What a bank of questions is about. Shared by the app and the server: the app sends a scope (ids and numbers only), and the
 * server looks the lesson text or syllabus topic up itself, so nothing a client sends can reach the question writer as an
 * instruction. Keep this file free of imports so both sides can load it.
 */
export type BankScope =
  /** One lesson: the questions are written from the lesson's own text. */
  | { kind: 'lesson'; id: string }
  /** One syllabus topic of a GCE subject, or one course unit of an HND / BTS specialty. */
  | { kind: 'topic'; group: string; topic: string }
  /** A few topics of a subject at once, for daily practice. `round` picks which topics, cycling through the syllabus. */
  | { kind: 'mixed'; group: string; round: number };

/** The part of a bank's name that comes from its scope. `round` is a request detail, not part of the name: a subject has one mixed bank. */
export function scopeKey(scope: BankScope): string {
  switch (scope.kind) {
    case 'lesson':
      return `lesson:${scope.id}`;
    case 'topic':
      return `topic:${scope.group}:${scope.topic}`;
    case 'mixed':
      return `mixed:${scope.group}`;
  }
}
