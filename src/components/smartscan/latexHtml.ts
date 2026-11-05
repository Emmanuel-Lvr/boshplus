/**
 * The page a formula is drawn in: KaTeX (pinned version, from jsDelivr) renders every $...$ and $$...$$ in the text,
 * then reports its height so the view can size itself. A formula KaTeX cannot read is shown as the original text in
 * red rather than dropped or guessed (throwOnError: false).
 *
 * With `markdown`, the text is one of Professor Ollie's answers: headings, numbered steps, bullets, tables, code blocks,
 * **bold**, *italic* and `code` become HTML first, so a whole answer is one page (one web view), not one per line.
 */

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist';

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** **bold**, *italic* and `code` in one escaped line. Maths ($...$) is left for KaTeX. */
function inline(line: string): string {
  return line
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isRule = (l: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));

/** Markdown (escaped) to simple HTML. */
export function answerHtml(text: string): string {
  const lines = escapeHtml(text.replace(/\r/g, '')).split('\n');
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  const close = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      close();
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      out.push(`<pre><code>${code.join('\n')}</code></pre>`);
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && isRule(lines[i + 1])) {
      close();
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && isTableRow(lines[i]); i++) rows.push(cells(lines[i]));
      i--;
      out.push(`<div class="tw"><table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    const heading = line.match(/^\s*#{1,6}\s+(.*)$/);
    if (heading) {
      close();
      out.push(`<h4>${inline(heading[1])}</h4>`);
      continue;
    }
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    if (numbered || bullet) {
      const kind = numbered ? 'ol' : 'ul';
      if (list !== kind) {
        close();
        out.push(kind === 'ol' ? `<ol start="${numbered![1]}">` : '<ul>');
        list = kind;
      }
      out.push(`<li>${inline((numbered ? numbered[2] : bullet![1]) ?? '')}</li>`);
      continue;
    }
    close();
    if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) out.push('<hr>');
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  close();
  return out.join('');
}

export function latexHtml(text: string, options: { color: string; size: number; post: string; markdown?: boolean; accent?: string; soft?: string }): string {
  const accent = options.accent ?? '#3d5afe';
  const soft = options.soft ?? 'rgba(61,90,254,0.08)';
  const body = options.markdown ? answerHtml(text) : escapeHtml(text);
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="${KATEX}/katex.min.css">
<style>html,body{margin:0;padding:0;background:transparent}body{color:${options.color};font:${options.size}px/1.55 'Nunito Sans',-apple-system,system-ui,sans-serif;word-wrap:break-word;-webkit-text-size-adjust:100%}
#t{${options.markdown ? '' : 'white-space:pre-wrap;'}overflow-x:auto}.katex{font-size:1.08em}.katex-display{margin:8px 0;padding:8px 10px;border-radius:12px;background:${soft};overflow-x:auto;overflow-y:hidden}
p{margin:0 0 10px}h4{margin:12px 0 6px;font-size:1em;color:${accent}}ul,ol{margin:0 0 10px;padding-left:22px}li{margin:3px 0}b{font-weight:800}
code{font-family:Menlo,monospace;font-size:.85em;background:${soft};padding:1px 4px;border-radius:5px}pre{background:#1b1b2e;color:#e8e6ff;padding:10px 12px;border-radius:12px;overflow-x:auto}pre code{background:none;padding:0;color:inherit}
.tw{overflow-x:auto;margin:0 0 10px}table{border-collapse:collapse;font-size:.9em}th,td{border:1px solid ${soft};padding:6px 9px;text-align:left;white-space:nowrap}th{background:${soft}}hr{border:0;border-top:1px solid ${soft};margin:10px 0}
#t>:last-child{margin-bottom:0}</style>
<script defer src="${KATEX}/katex.min.js"></script><script defer src="${KATEX}/contrib/auto-render.min.js"></script></head>
<body><div id="t">${body}</div><script>
function send(){var h=document.getElementById('t').getBoundingClientRect().height;${options.post}}
window.addEventListener('load',function(){try{renderMathInElement(document.getElementById('t'),{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],ignoredTags:['script','noscript','style','textarea','pre','code'],throwOnError:false,errorColor:'#ba1a1a'})}catch(e){}send();setTimeout(send,300)});
window.addEventListener('resize',send);
</script></body></html>`;
}
