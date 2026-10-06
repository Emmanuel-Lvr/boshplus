import { plainMaths } from './maths-text';

/** Takes the formatting out of a reply so it reads aloud naturally (no asterisks, backticks or code). */
export function plainForSpeech(text: string): string {
  return plainMaths(text)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[#>_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3500);
}
