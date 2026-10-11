/**
 * The topics a student can ask a new coding challenge on. The app and the server share this list: the app sends only an id,
 * so nothing a student types is ever put in front of the writer.
 */

export type GenerateLanguage = 'python' | 'javascript' | 'cpp' | 'sql';

export interface ChallengeTopic {
  id: string;
  name: string;
  /** What kind of task it is, in a sentence for the writer. */
  about: string;
  languages: GenerateLanguage[];
}

export const CHALLENGE_TOPIC_LIST: readonly ChallengeTopic[] = [
  { id: 'arithmetic', name: 'Variables and arithmetic', about: 'a function that does a small calculation with numbers (+ - * / %)', languages: ['python', 'javascript', 'cpp'] },
  { id: 'selection', name: 'Selection', about: 'a function that uses if / else to decide something from its input', languages: ['python', 'javascript', 'cpp'] },
  { id: 'iteration', name: 'Iteration', about: 'a function that uses a for or while loop to add up, count or build something', languages: ['python', 'javascript', 'cpp'] },
  { id: 'strings', name: 'Strings', about: 'a function that works with the letters of a piece of text', languages: ['python', 'javascript'] },
  { id: 'lists', name: 'Lists and arrays', about: 'a function that goes through a list (an array) of numbers and works something out', languages: ['python', 'javascript', 'cpp'] },
  { id: 'algorithms', name: 'Algorithms', about: 'a function that does a classic algorithm step by step (searching, finding the smallest, counting, a simple sort check)', languages: ['python', 'javascript', 'cpp'] },
  { id: 'select', name: 'SELECT', about: 'a query that picks columns from one table', languages: ['sql'] },
  { id: 'where', name: 'WHERE', about: 'a query that keeps only the rows that match a condition', languages: ['sql'] },
  { id: 'order', name: 'ORDER BY', about: 'a query that sorts rows', languages: ['sql'] },
  { id: 'aggregate', name: 'COUNT, SUM, AVG', about: 'a query that works out one number from many rows', languages: ['sql'] },
  { id: 'group', name: 'GROUP BY', about: 'a query that works out a number for each group of rows', languages: ['sql'] },
  { id: 'join', name: 'JOIN', about: 'a query that brings two tables together', languages: ['sql'] },
];

export const topicsForLanguage = (language: GenerateLanguage): ChallengeTopic[] => CHALLENGE_TOPIC_LIST.filter((t) => t.languages.includes(language));

export const getTopic = (id: string): ChallengeTopic | undefined => CHALLENGE_TOPIC_LIST.find((t) => t.id === id);
