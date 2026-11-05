import { useEffect, useId, useMemo, useState } from 'react';
import { View } from 'react-native';

import { latexHtml } from './latexHtml';

/** The web version: the same KaTeX page in a sandboxed frame that reports its height to us. */
export function LatexView({ text, color, size = 16, label, markdown, accent, soft }: { text: string; color: string; size?: number; label: string; markdown?: boolean; accent?: string; soft?: string }) {
  const [height, setHeight] = useState(size * 1.6);
  const id = `ss${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const html = useMemo(() => latexHtml(text, { color, size, markdown, accent, soft, post: `parent.postMessage({ssLatex:'${id}',h:Math.ceil(h)},'*');` }), [text, color, size, id, markdown, accent, soft]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.ssLatex === id && Number.isFinite(e.data.h)) setHeight(Math.min(Number(e.data.h) + 4, 2000));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [id]);
  return (
    <View accessible accessibilityLabel={label} style={{ height }}>
      <iframe title={label} srcDoc={html} sandbox="allow-scripts" style={{ border: 0, width: '100%', height: '100%', background: 'transparent' }} />
    </View>
  );
}
