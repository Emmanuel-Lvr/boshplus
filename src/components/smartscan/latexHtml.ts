/**
 * The page a formula is drawn in: KaTeX (pinned version, from jsDelivr) renders every $...$ and $$...$$ in the text,
 * then reports its height so the view can size itself. A formula KaTeX cannot read is shown as the original text in
 * red rather than dropped or guessed (throwOnError: false).
 */

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist';

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function latexHtml(text: string, options: { color: string; size: number; post: string }): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="${KATEX}/katex.min.css">
<style>html,body{margin:0;padding:0;background:transparent}body{color:${options.color};font:${options.size}px/1.5 'Nunito Sans',-apple-system,system-ui,sans-serif;white-space:pre-wrap;word-wrap:break-word;overflow-x:auto}.katex{font-size:1.08em}.katex-display{margin:6px 0;overflow-x:auto;overflow-y:hidden}</style>
<script defer src="${KATEX}/katex.min.js"></script><script defer src="${KATEX}/contrib/auto-render.min.js"></script></head>
<body><div id="t">${escapeHtml(text)}</div><script>
function send(){var h=document.getElementById('t').getBoundingClientRect().height;${options.post}}
window.addEventListener('load',function(){try{renderMathInElement(document.getElementById('t'),{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false,errorColor:'#ba1a1a'})}catch(e){}send();setTimeout(send,300)});
window.addEventListener('resize',send);
</script></body></html>`;
}
