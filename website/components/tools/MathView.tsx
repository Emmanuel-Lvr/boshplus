import type { ReactNode } from 'react';

/** The app's formula markup, already parsed (src/studytools/formulas/markup.ts): drawn as maths with plain HTML. */
export type MathNode =
  | { type: 'text'; value: string }
  | { type: 'sup'; children: MathNode[] }
  | { type: 'sub'; children: MathNode[] }
  | { type: 'limits'; sub: MathNode[]; sup: MathNode[] }
  | { type: 'frac'; numerator: MathNode[]; denominator: MathNode[] }
  | { type: 'group'; children: MathNode[] };

function render(nodes: readonly MathNode[]): ReactNode {
  return nodes.map((n, i) => {
    switch (n.type) {
      case 'text':
        return <span key={i}>{n.value}</span>;
      case 'sup':
        return <sup key={i}>{render(n.children)}</sup>;
      case 'sub':
        return <sub key={i}>{render(n.children)}</sub>;
      case 'group':
        return <span key={i}>{render(n.children)}</span>;
      case 'limits':
        return (
          <span key={i} className="mx-0.5 inline-flex flex-col-reverse items-center align-middle text-[0.6em] leading-none">
            <span>{render(n.sub)}</span>
            <span>{render(n.sup)}</span>
          </span>
        );
      case 'frac':
        return (
          <span key={i} className="mx-0.5 inline-flex flex-col items-center align-middle leading-tight">
            <span className="px-1">{render(n.numerator)}</span>
            <span className="w-full border-t-[1.5px] border-current px-1">{render(n.denominator)}</span>
          </span>
        );
    }
  });
}

/** Maths from the app's formula data. `nodes` comes from generated/formulas.json (typed loosely by the JSON import). */
export function MathView({ nodes, className }: { nodes: unknown; className?: string }) {
  return <span className={className}>{render(nodes as MathNode[])}</span>;
}
