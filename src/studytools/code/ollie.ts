import { describeError, type RunError } from './runner';

/** What the Code Playground sends to the tutor. Plain text, so it reads naturally in the chat. */

const MAX_CODE = 3000;

const fence = (language: string, code: string): string => {
  const clipped = code.length > MAX_CODE ? `${code.slice(0, MAX_CODE)}\n... (cut)` : code;
  return `\`\`\`${language}\n${clipped.replace(/\s+$/, '')}\n\`\`\``;
};

export function explainPrompt(languageName: string, code: string): string {
  return `Please explain this ${languageName} code to me line by line, as you would to a GCE student:\n\n${fence('', code)}`;
}

export function errorPrompt(languageName: string, code: string, error: RunError): string {
  return `My ${languageName} program stopped with this error:\n\n${describeError(error)}\n\nWhat does it mean and where should I look? Please guide me to the fix without just giving the whole answer.\n\nMy code:\n\n${fence('', code)}`;
}

export function helpPrompt(languageName: string, code: string, task?: string): string {
  return task
    ? `I am stuck on this ${languageName} exercise: ${task}\n\nHere is my code so far:\n\n${fence('', code)}\n\nCan you give me a hint without writing the full solution?`
    : `Can you look at my ${languageName} code and tell me how I could improve it?\n\n${fence('', code)}`;
}
