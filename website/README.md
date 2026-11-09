# BoshPlus website

The marketing site for the BoshPlus app: landing page, download links, features, AI tutor, app tour, pricing,
"Support us" donations, blog, privacy and terms. It lives in `website/` inside the app's repo but is its own
Next.js project (the Expo app's TypeScript, ESLint, Jest and Metro all skip this folder).

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · GSAP + ScrollTrigger ·
Motion for React · MDX · Stripe Checkout (hosted) · Zod.

## Run it

```bash
cd website
npm install
npm run dev          # http://localhost:3000
```

Other scripts:

```bash
npm run build        # production build (also type-checks)
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run icons        # rebuild the icon font after using a new Material Symbol
```

## Change the words: `content/en.ts` and `content/fr.ts`

Every piece of copy, price, link, store URL, contact address and image path is in `content/en.ts` (English),
grouped by section (`hero`, `features`, `pricing`, `support`, `faq`, `privacy`, `terms` …, plus `ui` for button
and screen-reader text and `meta` for page titles). `content/fr.ts` is the French version with exactly the same
shape: TypeScript fails the build if a key is missing, so add every new string to both files.

## Languages

English lives at the plain addresses (`/`, `/support` …) and French under `/fr` (`/fr`, `/fr/support` …). All
pages sit in `app/[lang]/`; rewrites in `next.config.ts` serve the plain addresses from `/en/...` behind the scenes,
and `/en/...` redirects to the plain address. Both languages are prerendered. Server components read the words with
`const { hero } = await dict()` (`lib/dict.ts`), client components with `useDict()`
(`components/providers/LangProvider.tsx`). Internal links go through `localize(lang, path)` (`lib/i18n.ts`); links
inside `content/fr.ts` are already under `/fr`. Each page sets its canonical URL and hreflang alternates with
`alternatesFor` (`lib/seo.ts`), and the sitemap lists both languages. The nav has an EN/FR switch (inside the menu on
phones). French blog post bodies are `content/blog/fr/<slug>.mdx`. Donations send French visitors to a French
Stripe page and back to `/fr/support/thanks`. The French legal pages are a translation marked as a draft: have both
reviewed together.

- **Store links:** set `site.stores.appStore` / `site.stores.googlePlay`. While both are `null` the badges say
  "Coming soon" and the page shows the waitlist instead.
- **Prices:** `pricing.premium.price` / `note` (now `[PRICE]` placeholders). Set `pricing.billingLive` to hide
  the "Payments coming soon" note.
- **Donation amounts and limits:** `support.amounts`, `support.min`, `support.max` (the API enforces the same).
- **Supporters wall:** stays hidden until `support.wall` has names, and only add people who opted in.
- **Stats card:** real numbers, nothing to type. Lessons, units, courses and subjects come from the app's course
  files via `generated/app-content.json`: after adding lessons, run `node scripts/website/export-app-data.mjs` at the
  repo root (a Jest test fails until you do). Students learning and questions answered come live from Supabase
  (`supabase/migrations/0013_website_stats.sql`, cached for an hour in `lib/server/stats.ts`) and only appear once
  they pass `stats.showLiveAt` in `content/en.ts` (100 students, 1,000 answers); until then the card shows units and
  courses instead.
- **Placeholders** are in `[square brackets]`. Testimonials and the weekly league are clearly
  labelled "sample" on the page. Replace them with real, consented content, or leave them marked.
- **Legal text** (`privacy`, `terms`) mirrors `src/legal/documents.ts` in the app, plus website and donation
  sections marked as drafts. Keep the two in step, and have them reviewed before launch.

## Change the look: `tokens.ts`

All colours (light and dark), subject colours, radii, the tactile edge, fonts, the type scale and motion timings
live in `tokens.ts`. `lib/tokens-css.ts` turns them into CSS variables, and the `@theme` block in
`app/globals.css` maps those onto Tailwind classes (`bg-primary`, `text-ink-muted`, `rounded-card` …). Tailwind 4
keeps its config in CSS, so that `@theme` block is the Tailwind config. Change a value in `tokens.ts` and the
whole site follows, in both themes.

Theme: follows the system by default. The nav toggle cycles system → light → dark and remembers the choice in
the browser (no flash on load).

## Motion

- **GSAP + ScrollTrigger** (loaded lazily by `lib/gsap-lazy.ts`) for everything tied to scrolling: reveals,
  word-by-word headlines (SplitText), parallax (`data-speed`), the velocity-reactive subjects marquee, the pinned
  app tour on desktop, the AI-tutor chat sequence (TextPlugin typing), the gamification count-ups and confetti,
  and the scroll progress bar. Page-wide effects are driven by data attributes in `components/motion/ScrollFx.tsx`:
  `data-reveal`, `data-reveal-group`, `data-split`, `data-speed`, and `data-count-up` (the first number in an element's
  text counts up from zero when it scrolls into view, e.g. the tools hub's "118 elements"; numbers already on screen
  keep their value). Inner pages use the same attributes on their card grids and lists. Components use `useLazyGSAP` (same idea as
  `useGSAP`); effects for server-rendered sections are small client components that find their DOM by id or data
  attribute (`GamificationFx`, `ScrollFx`).
- **Plain CSS** for the tactile buttons (`.tactile` edge + `.tactile-lift` spring lift/press in `globals.css`), so
  `Button` is a server component.
- **Motion for React** (always imported from `lib/motion.ts`, never `motion/react`) for interaction: the nav's
  sliding active pill, the mobile menu sheet, the theme toggle, showcase tabs and screen swaps (and swipe on
  phones), the quiz chips, the FAQ accordion, the donation card's chips and toggle, and form success states.
  The hero's pointer tilt (`Tilt`) is a few lines of spring physics with the same settings.
- **First paint is plain CSS** (the hero rises in without waiting for JavaScript, which keeps it fast). The top of
  every inner page (`ToolHeader`) does the same: the title and intro slide in, and Ollie pops in.
- **Page to page:** after a link inside the site, the new page fades in and rises a little (`components/motion/PageEnter.tsx`,
  Web Animations). Next keeps the pages you left mounted but hidden (Cache Components), so React's `<ViewTransition>`
  never sees a page leave; this runs whenever a page is shown instead, and never on the first load.
- **Celebrations:** joining the waitlist (or the donations list) bursts confetti from Ollie, who hops and dances
  (`EmailForm`); on a readiness result Ollie jumps for joy (8+), nods (5+) or gives an encouraging bounce (below 5)
  (`.ollie-ready` / `-onway` / `-build` in `globals.css`).
- **Ollie wiggles** when hovered (mouse/pen) or tapped: put `data-ollie` on a wrapper of its own around the picture
  (an animation there replaces any other on the same element). Hover is CSS; the tap is one page-wide listener
  (`components/motion/OllieWave.tsx`).
- **Reduced motion:** with `prefers-reduced-motion` nothing moves: GSAP effects are skipped
  (`gsap.matchMedia`), Motion is told to respect it (`MotionConfig reducedMotion="user"`), and CSS animations
  collapse to their end state. All real values (streak, XP) are in the HTML, so nothing is lost.

## Environment variables

Copy `.env.example` to `.env.local`:

| Variable | What it does |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Public URL (canonical links, sitemap, Open Graph, checkout return URLs). |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | The app's Supabase project, where form submissions go (same values as the app's `.env.local`). Needs `supabase/migrations/0012_website.sql` run once (and `0022_website_rate_limit.sql` for one send limit shared by every server instance; without it each instance limits on its own) (part of `supabase/setup-all.sql`; `npm run check:setup` at the repo root checks it). Without them, `next dev` keeps signups in memory (nothing saved) and a production server answers "something went wrong" rather than pretend. |
| `STRIPE_SECRET_KEY` | Creates hosted Stripe Checkout sessions for donations. |
| `STRIPE_WEBHOOK_SECRET` | Verifies Stripe's webhook signature before anything is recorded. Send the endpoint `checkout.session.completed` and `invoice.paid` (monthly renewals). |
| `NEXT_PUBLIC_MOMO_DONATIONS_LIVE`, `PAWAPAY_API_TOKEN`, `PAWAPAY_ENV` | Donations by MTN MoMo and Orange Money through pawaPay, in francs CFA. Needs `supabase/migrations/0023_pawapay.sql`. Set the pawaPay deposits callback URL to `/api/webhooks/pawapay` (it also settles the app's Premium payments). |
| `RESEND_API_KEY`, `CONTACT_NOTIFY_TO`, `CONTACT_NOTIFY_FROM` | Optional: email the team when a contact message arrives (Resend). The message is saved either way. |
| `NEXT_PUBLIC_DONATIONS_LIVE` | `true` to open donations. Until then (or without a Stripe key) the button reads "Donations opening soon" and joins the waitlist. |

## Forms and API routes

| Route | Purpose |
| --- | --- |
| `POST /api/waitlist` | Launch waitlist, and "tell me when donations open". |
| `POST /api/newsletter` | Footer newsletter. |
| `POST /api/contact` | Contact form on `/support`. |
| `POST /api/donate` | Validates the amount (whole dollars, `support.min`–`support.max`) and returns a Stripe Checkout URL. |
| `POST /api/webhooks/payments` | Stripe webhook (`checkout.session.completed`). Signature checked first. |

Every POST route checks the request comes from this site, rate-limits by IP, caps the body size, validates
with Zod (`lib/validate.ts`) and quietly drops honeypot hits. The forms check emails in the browser with
`lib/email.ts`, the same pattern the server's schema uses, so Zod never ships to the browser. The rate limiter is
in memory, which is fine for one server; on Vercel switch to a shared store (Upstash Redis or a Supabase table)
when traffic grows. Storage is in `lib/server/storage.ts`: it calls the `website_*` Postgres functions from
`supabase/migrations/0012_website.sql` with the secret key, like the app's server does. The tables refuse the
public keys, so nobody can read the email addresses from a browser.

**Payments:** card details never touch this site. Donations use Stripe's hosted Checkout page, which also emails
the receipt; `/support/thanks` never claims a payment succeeded. Only the verified webhook records a donation.
To use a local provider or mobile-money gateway instead, replace `lib/server/payments.ts` and the
`/api/donate` + webhook routes; the card and pages stay the same.

## Free study tools (`/tools`)

A periodic table (with a page for each of the 118 elements), a unit converter and formula sheets, at `/tools` and
`/fr/tools`. Their data is the app's own (`src/studytools/` at the repo root), exported into `generated/elements.json`,
`units.json` and `formulas.json` by `node scripts/website/export-app-data.mjs` (repo root); a Jest test fails when the
exported files are out of date. `lib/tools.ts` reads them in the page's language: element names and descriptions and
unit names are translated in `content/tools-fr.ts`; the formulas are English only for now (the French pages say so).
Pages: `app/[lang]/tools/`; components: `components/tools/`. The calculator, graph plotter and chemistry helpers stay
in the app (the bottom of every tools page points to it).

## Blog

Post cards (title, tag, date, art) are in `content/en.ts` and `content/fr.ts` → `blog.posts`; each post's body is
`content/blog/<slug>.mdx` (Markdown plus React components; styles in `mdx-components.tsx`). Add a post by
adding both.

## Images and icons

App art is copied into `public/` (mascot poses, subject icons, avatars, rank badges, the logo); the favicon
and Apple icon are `app/icon.png` / `app/apple-icon.png`. Images go through `components/ui/Img.tsx` (next/image's
`getImageProps`, rendered as a plain `<img>`: same optimised srcset, nothing to hydrate). Icons are Material
Symbols Outlined, self-hosted and cut down to the ~100 icons in use (`app/fonts/`, ~15 KB). After using a new
icon name, run `npm run icons`.

## SEO

Metadata and Open Graph in `app/layout.tsx` (share image generated by `app/opengraph-image.tsx`),
`app/sitemap.ts`, `app/robots.ts`, and JSON-LD for `MobileApplication` and `FAQPage` on the home page. No
ratings are claimed in structured data.

## Performance notes

Live site after the motion work (Lighthouse 12.8.2, mobile, 1 November 2026): `/` performance 98 on warm runs (LCP
2.2 s, CLS 0; a cold first run after a deploy scored 65), `/fr/tools` 90–100 (CLS 0); accessibility, best practices and
SEO 100.

Lighthouse 12.8 on a local production build (`npm run build && npm start`), 19 October 2026:

| Page | Mobile perf | Desktop perf | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- | --- |
| `/` | 84–93 (was 84–86, see below) | 100 | 100 | 100 | 100 |
| `/support`, `/privacy`, `/terms`, blog | 95–96 | | 100 | 100 | 100 |
| `/support/thanks` | 94 | | 100 | 100 | 69 (noindex on purpose) |

The home page's mobile score has two modes. When the hero is painted before the framework script starts running
(about half the runs), Lighthouse's simulated LCP is ~2.6 s and the score is 91–93; otherwise LCP is ~3.3 s (the
whole first-load JavaScript counts towards it) and the score is 84–87. On a busy machine the scores drop further,
so measure with nothing else heavy running. What made the difference (initial JS 302 KB → 190 KB gzip):

| Change | Where |
| --- | --- |
| GSAP + plugins load after hydration, each in its own task; set-ups run one per task, in mount order | `lib/gsap-lazy.ts` |
| ScrollFx set-up runs in idle slices of at most 8 ms (one SplitText headline per step) | `components/motion/ScrollFx.tsx` |
| Motion features (`domMax`) load after hydration; imports go through `lib/motion.ts` because `motion/react` re-exports through a namespace import that Turbopack can't tree-shake | `lib/motion.ts`, `lib/motion-features.ts`, `Providers.tsx` |
| Zod stays on the server; forms check emails with Zod's own pattern | `lib/email.ts`, `lib/validate.ts` |
| CSS-only `Button`, hook-free `Img`, `Tilt` with a tiny spring instead of Motion's `useSpring` | `components/ui`, `components/motion/Tilt.tsx` |
| Gamification and the blog row are server markup with small client parts | `GamificationFx.tsx`, `BlogArrows.tsx` |
| Sections below the hero skip the first paint, then render one per frame | `lib/first-paint.ts` |
| `em` instead of `ch` for max-widths (1ch of Nunito Sans = 0.6em) | section headings, hero, features, CTA |

Things that matter on this site:

- **Keep the hero text visible from the first paint.** It slides in (`.intro-text`) but never starts at opacity 0,
  or Chrome has no Largest Contentful Paint to report.
- **Nothing may scroll during load.** A scroll-snap row whose `scroll-padding` doesn't match its padding snaps
  itself on load, and on touch devices Chrome then stops measuring LCP (the blog row uses `scroll-px-*` for this).
- **Don't wrap home sections in `<Suspense>`.** With Cache Components each boundary streams as a hole that a script
  fills in later, which delays the hero by seconds.
- **No `ch` units.** `ch` needs real font metrics while styles are computed, before Nunito is ready, so Chrome
  looks up the fallback fonts on the spot (slow on macOS).
- **Home sections stay direct `<section>` children of `<main id="main">`.** The first-paint script counts them
  with `#main > section:nth-of-type(…)`. GSAP set-up calls `window.__bpRenderAll()` first, so ScrollTrigger
  always measures the real layout.
- **Nothing may leave an `AnimatePresence` during hydration.** Motion's features arrive just after it, and an exit
  started before then never finishes (ThemeToggle keeps its icon key fixed until the first click for this reason).
- **Keep GSAP, Motion's features and Zod out of the first load.** Import GSAP only through `lib/gsap-lazy.ts`
  (`lib/gsap.ts` is for code that needs it at once, like ThanksFx), Motion only through `lib/motion.ts`, and the
  email check from `lib/email.ts`.
- `app/icon.png` is a 197 KB, 512 px PNG. It loads after the first paint, so it doesn't affect the score, but a
  smaller favicon would save data.

## Deploy to Vercel

1. Import the repo in Vercel and set **Root Directory** to `website`.
2. Framework preset: Next.js (build `npm run build`, output is automatic).
3. Add the environment variables above (Production and Preview).
4. Deploy, then point your domain at it and set `NEXT_PUBLIC_SITE_URL` to that domain. Now: `https://boshplus.vercel.app`;
   the project's first address, `boshplus-website.vercel.app`, forwards there (`next.config.ts`, except `/api/`). With
   your own domain later, add it to the project, set `NEXT_PUBLIC_SITE_URL`, and point that redirect at it.
5. When donations open: create a Stripe webhook to `https://<your-domain>/api/webhooks/payments` for
   `checkout.session.completed`, add its secret, and set `NEXT_PUBLIC_DONATIONS_LIVE=true`.
