/** "1st", "2nd", "11th"; in French "1er", "2e". `kind` comes from the strings, so it follows the app's language. */
export function ordinal(n: number, kind: string): string {
  if (kind === 'fr') return n === 1 ? '1er' : `${n}e`;
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
}
