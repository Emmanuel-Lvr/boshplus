/**
 * Inline script in the root layout's <head> (app/[lang]/layout.tsx); it does its work on the home page only ("/", "/fr").
 * It runs while the HTML is parsed, before the first paint. It lives in the <head>, not in the page, because React
 * re-creates a page's <script> on every in-site visit (and warns: scripts it creates never run); the <head> stays put,
 * and the work only matters on a full page load anyway.
 *
 * The sections after the hero skip rendering for the first frame (content-visibility: auto; one that is on screen,
 * like the subjects strip on a desktop, still renders), so the browser only styles and lays out what is visible
 * before painting it.
 * Then one section per animation frame is handed back, so the deferred style and layout work is spread over
 * short tasks instead of one long one. Within a few hundred milliseconds everything renders as normal, and
 * before GSAP measures the page lib/gsap-lazy.ts calls window.__bpRenderAll(), which ends it at once.
 *
 * Without JavaScript, or in a browser without content-visibility, nothing changes. The rule lives in a <style>
 * the script adds to <head>, so React never sees a changed element.
 */
export const firstPaintScript = `(function(){
var p=location.pathname;if(p.length>1&&p.charAt(p.length-1)==='/')p=p.slice(0,-1);if(p!=='/'&&p!=='/fr'&&p!=='/en')return;
if(!window.CSS||!CSS.supports('content-visibility','auto'))return;
var d=document,s=d.createElement('style'),k=2;
function rule(){s.textContent='#main>section:nth-of-type(n+'+k+'),#main~footer{content-visibility:auto;contain-intrinsic-size:auto 900px}'}
function done(){if(s.parentNode)s.parentNode.removeChild(s)}
function step(){if(!s.parentNode)return;if(++k>d.querySelectorAll('#main>section').length+1)return done();rule();requestAnimationFrame(step)}
window.__bpRenderAll=done;
rule();d.head.appendChild(s);
requestAnimationFrame(function(){setTimeout(function(){requestAnimationFrame(step)},0)});
})();`;

declare global {
  interface Window {
    /** Ends the first-paint deferral (see firstPaintScript) so every section is rendered. */
    __bpRenderAll?: () => void;
  }
}
