# BoshPlus website — Google Stitch prompt (v2)

**How to use**
1. Open the existing BoshPlus Stitch project (so the design system carries over) or create a new one named `BoshPlus Website`.
2. Attach images if Stitch allows it: the Professor Ollie mascot PNGs (`assets/images/mascot/`), the logo (`assets/images/logo.png`), and **real screenshots from the app** (Home, Tutor, Past Questions, Learn, Profile). Phone mockups should show the real app, not invented screens.
3. Paste **PART 0** first. Then paste **one screen prompt at a time** and approve it before the next. Re-paste PART 0 at the start of every new Stitch session.
4. Generate desktop (1440×900) first, then run the same prompt again with "Now the mobile version, 390×844, redesigned for thumbs, not shrunk" for mobile.

Why this is split up: Stitch gives much better results on one focused screen than on a 34-section brief. Animation libraries, SEO, lazy loading and code splitting are build decisions, not design decisions, so they are not in here (see the end of this file).

---

# PART 0 — MASTER BRIEF (paste first, every time)

## Role and goal
You are a senior product designer. Design the official website for **BoshPlus** ("Learn. Play. Level Up."), a gamified exam-preparation app for students in Cameroon: **GCE Ordinary Level, GCE Advanced Level, HND and BTS**. The site has one job: make a student think "this looks like a real product" and tap **Download BoshPlus**.

Visual direction: **Apple-level restraint with BoshPlus personality.** Apple's principles (whitespace, huge type, one idea per screen, product as hero), but a young African student's energy: a warm mascot, XP and streaks, local exams. Not a school website, not a WordPress template, not a generic SaaS page, not a kids' site, not a rainbow dashboard.

## Storytelling rule (most important)
Every section answers one question: **"What does BoshPlus do for me?"** One big headline, one short line, one beautiful visual, then breathing room. Never show more than one idea per viewport. Short copy, no paragraphs over 2 lines in hero or feature sections.

## Colour
- Light: page #FFFFFF, alternate sections #F5F5F7, ink #111111, muted ink #6E6E73, hairline border #E5E5EA.
- **One accent: BoshPlus Blue #3D5AFE** (pressed #2741D9). It is used for primary buttons, links, selected states and key numbers.
- Secondary accents, used sparingly and only inside product visuals, never as section backgrounds: purple #7C4DFF (AI), yellow #FFC93C (XP and rewards), orange #FF8F1F (streaks), green #22C55E (success).
- At most **one soft gradient per section** (blue to purple, very low saturation). No full-colour sections except the dark ones.
- Dark mode: #000000, #111111, #1C1C1E surfaces, text #FFFFFF / #A1A1A6, accent lightened to #8C9EFF for text and links (the solid button stays #3D5AFE). Every screen must exist in both. Use a sun/moon toggle in the nav.

## Type
**Inter** (fallback system-ui, SF Pro). Hero headline 88–120px desktop / 44–52px mobile, weight 800, letter-spacing −3%, line height 1.0. Section headlines 56–72px / 32–36px. Body 18–20px desktop / 17px mobile in muted ink. Nothing below 14px. Numbers (XP, countdown, prices) are tabular and bold.

## Shape and depth
Cards radius 28, buttons fully round pills (52px high, 44px in the nav), images radius 24. Soft layered shadows (0 20px 60px rgba(0,0,0,.08)). Glass is allowed in exactly two places: the floating nav and small floating chips on product visuals (white 70% + blur 20 + 1px border). Everything else is flat. No heavy borders, no outlines on cards in light mode.

## Layout
- Desktop 1440 wide, content max width 1200, 12 columns, 120px vertical padding between sections.
- Mobile 390 wide, 20px gutters, 72px between sections, touch targets 48×48 minimum, **sticky bottom "Download BoshPlus" bar after the hero**.
- **Floating nav:** a centered glass pill 16px from the top. Left logo, centre links (Features, Exams, Resources, Pricing), right "Sign in" text link and a blue "Download" pill. Add the theme toggle as a small circular icon button. Mobile: compact pill with logo left and menu button right; the open menu is a full-screen sheet with large links and the Download button at the bottom.
- Icons: Material Symbols Outlined, rounded, 24px. Never emoji as UI icons.

## Mascot: Professor Ollie
A blue academic owl wearing a graduation cap and holding a book. Use the attached art exactly; do not redraw him or add poses. Poses available: neutral, teaching, celebrating, crowned. He is smart, warm and a little cheeky, never babyish. At most one Ollie per screen, large when he appears. Speech bubbles are white glass chips with 16px text.

## Real content only
Use real BoshPlus content, never lorem ipsum. Do **not** invent user counts, ratings, awards, press logos or testimonials. Where a number is needed for a product visual (XP, streak, countdown) it is clearly sample UI. Facts you can use: BoshPlus supports GCE O/L, GCE A/L, HND (130 official specialties) and BTS (103 official specialties). The AI tutor is locked to the student's chosen exam level. The app works in English with French for navigation, tutor and scanner. The app is **not yet in the stores**, so every download area shows "Coming soon" with "Join the early access list" (email field + button). Do not show store badges as live.

## Motion (annotate, because Stitch exports static screens)
Add a short caption under each section frame in a muted note style only if useful: e.g. "phone floats and rotates 6° on scroll", "cards lift 8px on hover", "nav shrinks and turns opaque on scroll". Keep motion to: fade-and-rise on enter, subtle parallax on product visuals, spring hover on cards and buttons, Ollie's idle float. Respect reduced motion.

## States every screen must cover
Default, hover and focus (visible 3px blue focus ring), loading skeleton for lists and search results, empty state ("No results. Try another subject." with Ollie neutral), and error state (inline, rose #FF4D6D, with a retry button).

## Never
Stock photos of classrooms or graduates. Cluttered feature grids. More than one primary button per viewport. Purple-pink hero gradients. Floating 3D blobs. Drop shadows on text.

---

# BATCH A — HOME (generate each as its own frame, then stack)

## A1 — Home: Hero
Frame `Home — 1 Hero`. Full-viewport, white. Floating nav at top.
- Small pill badge above the headline: "Built for students. Designed for success."
- Headline, two lines, centred, huge: **"Your exams. Your advantage."**
- Sub: "BoshPlus gives you everything you need to prepare smarter, stay consistent and walk into your exams with confidence."
- Buttons: primary blue pill **"Download BoshPlus"**, secondary text button with arrow **"Explore the platform"**. Under them in muted 14px: "Coming soon to iPhone and Android".
- Visual: one large smartphone, centred below the text, rising from the bottom edge and cropped by the viewport (premium product-reveal composition). Slight 6° tilt, soft shadow, thin reflection. The screen shows the real **Home dashboard** from the attached screenshot: greeting, XP and level, streak, exam countdown, today's mission. Around the phone, 3 small glass chips at different depths: "🔥 18-day streak" (flame icon, not emoji), "+10 XP", "GCE A/L Mathematics".
- Mobile: headline 44px, phone below the buttons, sticky Download bar appears on scroll.

## A2 — Home: Meet Professor Ollie
Frame `Home — 2 Ollie`. Background shifts to soft blue-white gradient (#EEF2FF to #FFFFFF); dark mode deep navy to black.
- Headline: **"Meet Professor Ollie."** Sub: "Your personal study companion."
- Ollie large and centred, floating gently. Four speech chips around him at different angles: "Need help?", "Let's study.", "You're on a streak!", "Keep going!".
- Annotation: on hover his eyes follow the cursor and he does a small hop.
- CTA: "Meet your AI tutor" (secondary pill).

## A3 — Home: Everything you need
Frame `Home — 3 Features`. Headline: **"Everything you need. Nothing you don't."**
Six large feature cards, each a different aspect ratio in a bento layout (2 wide, 2 tall, 2 square), light surface #F5F5F7, radius 28, one headline, one line, one visual cropped from the real app:
1. **AI Tutor**: "Learn with an AI tutor that explains difficult concepts in a way you understand." Visual: Ollie + chat bubbles.
2. **Past Questions**: "Practice with questions designed around the exams that matter." Visual: paper list with year chips.
3. **Study Planner**: "Turn your goals into a plan you can actually follow." Visual: week calendar.
4. **Exam Countdown**: "Know exactly how much time you have left." Visual: big days number.
5. **Progress**: "See your improvement at a glance." Visual: weekly chart and subject mastery rings.
6. **Gamification**: "Study. Earn XP. Build your streak. Level up." Visual: level badge and XP bar.
Mobile: a single horizontal scroll-snap carousel of full-width cards with page dots.

## A4 — Home: Built around your exams
Frame `Home — 4 Exams`. Headline: **"Built around your exams."**
Four large cards in a 2×2 grid: **GCE Ordinary Level**, **GCE Advanced Level**, **HND**, **BTS**. Each: a Material icon in a tinted circle, a one-line description, 3 example subject chips (O/L: Mathematics, Biology, Geography. A/L: Pure Maths with Mechanics, Chemistry, Economics. HND: choose from 130 specialties. BTS: choose from 103 specialties), and an arrow button. Hover state: card rises 8px, gradient behind it shifts. Each card links to its exam page.

## A5 — Home: Your study journey, your way
Frame `Home — 5 Personalisation`. Headline: **"Your study journey. Your way."** Sub: "Pick your level once. BoshPlus shows only what's yours."
Left: four selectable level chips (GCE O/L, GCE A/L, HND, BTS), A/L selected. Right: a phone showing the app filtered to that level. Below: a three-step strip: "Choose your level → Pick your subjects → Get your personal path". Rule to express: after choosing, **only** that level's courses, papers, progress and countdowns appear.

## A6 — Home: Make studying addictive
Frame `Home — 6 Gamification`. Dark section (#000). Headline: **"Make studying addictive."**
Centre: a premium game-style panel: "LEVEL 12", "2,480 XP" with a yellow progress bar, "18-day streak" with an orange flame icon, "Next reward: complete 3 more quizzes." Around it 6 small tiles: XP, Levels, Streaks, Achievements, Leaderboards, Daily challenges. Confetti accents are tiny and subtle. Premium and not childish.

## A7 — Home: Don't just study. Understand.
Frame `Home — 7 AI Tutor`. Dark section, purple glow behind the content. Headline: **"Don't just study. Understand."**
A large chat panel. Student: "I don't understand this networking question." Ollie: "Let's break it down step by step." Then an explanation card with a short numbered breakdown, an example, two follow-up chips ("Explain simpler", "Give me an example") and a "Generate a quiz on this" button. Add a small badge: "Locked to your exam level". CTA: "Explore AI Tutor".

## A8 — Home: Every day counts
Frame `Home — 8 Countdown`. Dark minimal. Headline: **"Every day counts."**
Huge numerals: **42 DAYS · 12 HOURS · 34 MINUTES**. Beneath: Next exam "GCE A/L Mathematics", date, and a "Preparation 64%" bar. CTA: "Start preparing". Label it clearly as sample data.

## A9 — Home: Everything in your pocket
Frame `Home — 9 App showcase`. Headline: **"Everything you need. In your pocket."**
Six phones in a gentle fan at different depths (centre largest, sides smaller and slightly blurred): Home, AI Tutor, Past Questions, Study Planner, Progress, Profile, all from the real app screenshots. Mobile: a snap carousel.

## A10 — Home: Download
Frame `Home — 10 Download`. One of the strongest sections. Light gradient card, radius 40, wide.
Headline: **"BoshPlus is ready when you are."** Sub: "Start preparing smarter today."
Two disabled-looking store buttons with "Coming soon" tags, an early-access email field with the button "Join the early access list", a QR placeholder labelled "Scan when we launch", and an iPhone and an Android phone overlapping. A small version card: "Version, release date and what's new will appear here at launch."
Annotation: device detection on the live site shows only the App Store button on iPhone, only Google Play on Android, both plus the QR code on desktop.

## A11 — Footer
Frame `Footer`. Oversized "BoshPlus" wordmark and the tagline **"Study smarter. Go further."** Four columns: Product (Features, AI Tutor, Pricing, Download), Exams (GCE O/L, GCE A/L, HND, BTS), Resources (Blog, Study Tips, Past Questions, Support), Company (About, Contact, Privacy, Terms). Social icons row, language switch (EN / FR), theme toggle, "© 2026 BoshPlus. All rights reserved."

---

# BATCH B — PRODUCT PAGES

## B1 — Features
Frame `Features`. Page title "One app. Every way to prepare." Six full-width alternating story sections (visual left, copy right, then swap), one per feature from A3 with a 3-bullet detail each. Ends with the Download section (A10).

## B2 — AI Tutor
Frame `AI Tutor`. Dark hero: "Your tutor. Always on." Sections: (1) a conversation demo, (2) "Snap a question" showing the scanner reading a printed question, (3) "Ask out loud" showing the voice button, (4) "Knows your exam" with the line "Answers are tied to your exam level and subject", (5) a trust note: "AI can make mistakes. Check important answers with your teacher." and a note that answers are double-checked, (6) CTA.

## B3 — Exams hub
Frame `Exams`. Headline "Pick your exam." Four large cards, a short "How we cover it" row (past questions, lessons, tutor, countdown), CTA.

## B4 — Exam detail template (generate for HND, then reuse for the other three)
Frame `Exam — HND`. Hero: "HND, built around your specialty." Sections: a searchable specialty picker preview ("Search 130 specialties"), what's inside (past papers, lessons, AI tutor, countdown), a sample subject grid, a "How preparation works" 3-step strip, FAQ (3 questions), and the Download section. Meta label at top: "Higher National Diploma · Cameroon". For BTS use 103 specialties. For GCE O/L and A/L replace the picker with a subject-code list (e.g. Pure Maths with Mechanics 765, Further Maths 775) and mention the GCE Board.

---

# BATCH C — RESOURCES, PRICING, DOWNLOAD

## C1 — Resources hub
Frame `Resources`. Headline "Knowledge, organised." Large search field with the placeholder "Search past questions, notes, guides…". Filter chips: All, GCE O/L, GCE A/L, HND, BTS. Six resource-type cards: Past Questions, Study Notes, Revision Guides, Exam Tips, Subject Resources, Practice Quizzes. Below, a result grid showing: loading skeletons, a populated state, and an empty state.

## C2 — Blog / Resources articles
Frame `Blog`. Title "BoshPlus Resources". Category tabs: Study Tips, Exam Preparation, GCE, HND, BTS, AI & Learning. Apple News layout: one large featured article, then a 3-column grid. Each card: image (abstract illustration with brand colours, not stock photos), category chip, title, 2-line description, "5 min read" and a date. Use real-sounding titles such as "How to revise Mathematics in 30 days", "What to do the night before your GCE paper", "Using an AI tutor without cheating yourself".

## C3 — Pricing
Frame `Pricing`. Headline "Start free. Go further when you're ready." Monthly / Yearly toggle with a "Save 33%" pill on Yearly. Two cards only: **Free** and **Premium** (Premium is highlighted with a blue edge and a "Most popular" tag). Premium list, 7 lines max: Unlimited AI Tutor, Premium past papers, Advanced analytics, Unlimited quizzes, Personalised study plans, Exclusive resources, Offline papers. Use clearly placeholder prices in XAF (for example Premium 1,500 XAF/month or 12,000 XAF/year; mark as sample). Beneath: a short comparison table and 4 pricing FAQs. Single CTA "Download BoshPlus".

## C4 — Download
Frame `Download`. Same as A10 but full page: device-aware button states drawn as three variants (iPhone, Android, Desktop with QR), a "Latest version" card with placeholders, and system requirements.

---

# BATCH D — COMPANY AND SUPPORT

## D1 — About
Frame `About`. Editorial. Headline "We're building better ways to learn." Sections with huge type and one image or illustration each: Our mission, Our vision, Why BoshPlus, Who we serve, The future of exam preparation. End with a plain team and contact note. No invented founders or stats.

## D2 — Support
Frame `Support`. Headline "How can we help?" Search "Search BoshPlus support…". Seven category cards: Account, Subscriptions, AI Tutor, Past Questions, Payments, Downloads, Technical issues. A "Contact support" button and a popular articles list.

## D3 — FAQ
Frame `FAQ`. Accordion with: What is BoshPlus? Which exams does it support? Is it free? Does it work offline? How does the AI Tutor work? Can I prepare for HND? Can I download past questions? How do I subscribe to Premium? How do I download the app? Write honest answers: it's launching soon, offline papers are a Premium feature, and the AI Tutor can make mistakes.

## D4 — Contact
Frame `Contact`. A clean form (name, email, topic dropdown, message), side card with email and support hours, success and error states.

## D5 — Privacy and Terms
Frame `Privacy` and frame `Terms`. Calm long-form layout: sticky table of contents on the left, 720px reading column, "Last updated" date, a plain-language summary box at the top. Privacy must mention that AI features send a question to a service only after consent.

---

# BATCH E — SYSTEM CHECK

## E1 — Dark mode and mobile pass
Re-run A1, A6, A10 and C3 in dark mode. Then re-run A1, A3, A10 and the open menu in mobile (390×844). Check: contrast at least 4.5:1, a visible focus ring, tap targets at least 48px, no horizontal scroll.

---

# Not for Stitch (build notes for the developer)
- Motion: GSAP ScrollTrigger or Framer Motion, `prefers-reduced-motion` fallback, transform and opacity only.
- SEO: one page per exam with its own title, description, canonical, FAQ schema, and Open Graph image. Target phrases: BoshPlus, Cameroon GCE preparation, GCE past questions, HND preparation Cameroon, BTS preparation Cameroon, AI tutor for students.
- Performance: lazy-loaded responsive images (WebP/AVIF), code-split per route, theme stored in `localStorage` with a no-flash inline script.
- Device-aware download buttons via user agent, with QR on desktop.
