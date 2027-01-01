// Kept apart from format.ts, which the website copies word for word.

/** A number (or a line with numbers in it) as the student writes it: French uses a comma, and leaves the "." of a word alone. */
export const localNumber = (text: string, language: string): string => (language === 'fr' ? text.replace(/(\d)\.(?=\d)/g, '$1,') : text);

/** A sum as the student writes it: French has the comma for decimals, so two values in a function are kept apart by a ";". */
export const writtenSum = (expression: string, language: string): string => localNumber(language === 'fr' ? expression.replace(/,\s*/g, ' ; ') : expression, language);
