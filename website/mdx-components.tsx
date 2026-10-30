import type { MDXComponents } from 'mdx/types';

/** Styles for blog posts written in MDX (content/blog/*.mdx). */
const components: MDXComponents = {
  h1: (props) => <h1 className="text-headline-lg font-black tracking-tight text-ink" {...props} />,
  h2: (props) => <h2 className="mt-6 text-[26px] leading-8 font-extrabold text-ink" {...props} />,
  h3: (props) => <h3 className="mt-4 text-xl font-extrabold text-ink" {...props} />,
  p: (props) => <p className="text-[17px] leading-[28px] font-medium text-ink-muted" {...props} />,
  ul: (props) => <ul className="flex list-disc flex-col gap-2 pl-6 text-[17px] leading-7 text-ink-muted marker:text-primary" {...props} />,
  ol: (props) => <ol className="flex list-decimal flex-col gap-2 pl-6 text-[17px] leading-7 text-ink-muted marker:font-black marker:text-primary" {...props} />,
  a: (props) => <a className="font-extrabold text-primary underline-offset-2 hover:underline" {...props} />,
  strong: (props) => <strong className="font-extrabold text-ink" {...props} />,
  blockquote: (props) => <blockquote className="rounded-card border-l-0 bg-tint p-5 text-[17px] font-semibold text-ink" {...props} />,
  code: (props) => <code className="rounded-md bg-tint px-1.5 py-0.5 font-mono text-[0.9em] text-primary" {...props} />,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
