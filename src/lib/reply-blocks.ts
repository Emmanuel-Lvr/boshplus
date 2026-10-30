import { latexToUnicode, looksLikeFormula, plainMaths } from './maths-text';

export type Block =
  | { kind: 'code'; text: string }
  | { kind: 'bullet'; text: string; marker: string; step: boolean }
  | { kind: 'formula'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'rule' }
  | { kind: 'para'; text: string };

/** Stands in for a display equation ($$...$$) while the text is split into lines. */
const FORMULA_MARK = /^\u0000F(\d+)\u0000$/;

/**
 * Splits the tutor's reply into code blocks, formulas, headings, dividers, bullet lines and paragraphs. Anything it does
 * not understand stays plain text. Maths written in LaTeX is turned into Unicode here, outside code.
 */
export function toBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const parts = source.replace(/\r\n/g, '\n').split(/```[^\n]*\n?/);
  parts.forEach((rawPart, i) => {
    if (i % 2 === 1) {
      const code = rawPart.replace(/\n+$/, '');
      if (code.trim()) blocks.push({ kind: 'code', text: code });
      return;
    }
    // A display equation ($$...$$) gets a line of its own, set apart as a formula.
    const formulas: string[] = [];
    const part = plainMaths(
      rawPart.replace(/\$\$([^$]+)\$\$/g, (_, f: string) => {
        formulas.push(latexToUnicode(f));
        return `\n\n\u0000F${formulas.length - 1}\u0000\n\n`;
      }),
    );
    for (const chunk of part.split(/\n{2,}/)) {
      const lines = chunk.split('\n').filter((l) => l.trim());
      let para: string[] = [];
      const flush = () => {
        // Lines that are all equations, not sentences (one line, or a few worked lines), are shown as a formula.
        if (para.length && para.every(looksLikeFormula)) blocks.push({ kind: 'formula', text: para.join('\n') });
        else if (para.length) blocks.push({ kind: 'para', text: para.join('\n') });
        para = [];
      };
      for (const line of lines) {
        const mark = line.trim().match(FORMULA_MARK);
        if (mark) {
          flush();
          blocks.push({ kind: 'formula', text: formulas[Number(mark[1])] });
          continue;
        }
        const heading = line.match(/^\s*#{1,6}\s+(.*)$/);
        if (heading) {
          flush();
          blocks.push({ kind: 'heading', text: heading[1].replace(/\*\*/g, '') });
          continue;
        }
        if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
          flush();
          blocks.push({ kind: 'rule' });
          continue;
        }
        const bullet = line.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/);
        if (bullet) {
          flush();
          // Numbered lists are steps: they keep their numbers, shown in a badge; everything else gets a dot.
          const step = /\d/.test(bullet[1]);
          blocks.push({ kind: 'bullet', text: bullet[2], marker: step ? bullet[1].replace(/\D/g, '') : '•', step });
        } else para.push(line.trim());
      }
      flush();
    }
  });
  return blocks;
}
