# [APP NAME] — Mobile Design Prompt (v2)

**How to use:** Paste PART 0 at the start of every session (it is the source of truth). Then paste ONE batch (A–F) at a time, and approve each before moving on. Replace every `[bracket]`.

**Confirm before running:** app name · target market/curriculum (I assumed Cameroon / West & Central Africa because of GCE and HND; change it if wrong) · design tool (Figma, Stitch, v0, etc.) · mascot yes/no · local currency and prices.

---

# PART 0 — MASTER BRIEF (always include)

## Role and goal
You are a senior product designer. Design **[APP NAME]**, a gamified learning and exam-prep app, as high-fidelity, production-ready mobile UI that a small team can build in **React Native + Expo** (iOS + Android). Every screen must look like part of one product. Reuse the tokens, components and sample data below instead of inventing new ones.

## Product
- **Audience:** students roughly 14–25 preparing for GCE, HND, school or university exams. **Assumed market:** [Cameroon / West & Central Africa]. So: mid-range Android is the primary device, mobile data is costly and connectivity is unreliable. Design offline and "downloaded" states, keep illustrations lightweight, show prices in local currency [XAF/NGN] and mention mobile money.
- **Core loop:** LEARN → PRACTICE → EARN XP → LEVEL UP → BUILD STREAKS → MASTER SUBJECTS.
- **Feel:** Duolingo's reward loop, Khan Academy's clarity, a modern game's polish. Energetic, not childish. Premium, not corporate.

## Design principles (in priority order)
1. **One primary action per screen**, obvious within one second.
2. **Reward every meaningful action, never block learning.** Celebrations last ≤2s and are skippable.
3. **Calm canvas, playful rewards.** White backgrounds. Color is concentrated in progress, rewards, CTAs and subject identity. Never rainbow the whole screen.
4. **Low pressure.** No shaming copy, no red walls. Timers are soft and optional.
5. **Accessible by default** (see rules below).

**Avoid:** dashboard/Bootstrap-style cards, walls of text, more than one gradient per screen, dark-heavy UI, clutter, childish cartoon excess.

## Information architecture
Bottom tabs (5): **Home · Learn · Practice · Community · Profile**
- **Home:** dashboard, mission, continue, daily challenge. Header: notifications bell, AI Tutor button.
- **Learn:** subjects → learning path → lesson.
- **Practice (hub):** Daily Challenge, Quizzes, Flashcards, Mistake Bank, Mock Exams, Scan a Question, AI Tutor.
- **Community:** feed + Leaderboard (segmented control).
- **Profile:** stats, Progress, Achievements, Study Plan, Bookmarks, Settings, Premium.
Full-screen flows (lesson, quiz, scanner, celebrations) hide the tab bar.

## Design tokens
**Color**
| Role | Token | Hex |
|---|---|---|
| Primary / active nav / CTA | Blue | #3D5AFE |
| Level, AI Tutor, Premium | Purple | #7C4DFF |
| XP and rewards only | Yellow | #FFC93C |
| Streak | Orange | #FF8F1F |
| Subject accents | Cyan #19C6E6 · Lime #8BD93A · Pink #FF5C9E · Teal #12B5A0 | |
| Correct | Green | #1F9D55 (tint #E3F6EA) |
| Incorrect | Red | #D92D3A (tint #FDE8EA) |
| Text / secondary / line | Ink #14142B · Ink-2 #55586E · Line #E6E8F0 | |
| Canvas / alt canvas | #FFFFFF · #F5F6FB | |

Each accent gets a light tint (card fill) and a dark 700 shade (text on tint). **Subject mapping (fixed everywhere):** Mathematics=Blue, Physics=Purple, Chemistry=Pink, English=Orange, Computer Science=Cyan, Biology=Lime, Economics=Teal.

**Type:** Nunito (Black/ExtraBold headings and big numbers, SemiBold section titles, Regular body). JetBrains Mono for code. Scale: Stat 40–56 · Display 32/40 · H1 26/32 · H2 20/28 · Body 16/24 · Caption 13/18 (never below 12). Tabular figures for XP, timers, scores.

**Spacing:** 8pt grid (8/16/24/32/40/48; 4 only for icon-to-label gaps). Screen gutter 16–24. **Radius:** 12 inputs/chips · 16 cards · 24 hero cards/modals · pill buttons. **Shadow:** two levels only, tinted with Ink at 8% and 14%.

**Tactile style:** buttons and answer cards have a 4pt darker bottom edge that compresses on press. Everything else uses soft shadow.

**Icons and illustration:** one rounded icon set (Phosphor or Lucide, 24px, 2px stroke), used for all UI chrome. Emoji only appear inside copy and notifications, never as nav or button icons (they render differently on iOS and Android). Illustrations: flat shapes with soft gradients, one consistent style. [Optional mascot: a friendly character used for onboarding, empty states, AI Tutor and celebrations.]

**Frame:** 390×844 (iPhone 15), check at 360×800 (small Android). Respect safe areas. Tab bar 64pt + inset. Minimum touch target 48×48. **Light theme only for v1**, but define tokens so dark mode can be added.

## Motion and feedback
- Standard 200ms ease-out. Press: 100ms scale to 0.97. Progress fill: 600ms spring. XP "+N" floats up over 700ms. Screen transitions are shared-element or slide, never flashy.
- **Confetti (≤1.2s) only for:** level-up, badge unlock, quiz ≥80%, streak milestones (7/30/100).
- Haptics: light on select, success on correct, soft tap on incorrect (never harsh).
- **Reduce Motion:** replace all of the above with a fade and a static state. Show this variant for the level-up modal.

## Accessibility rules
Text contrast ≥4.5:1 (≥3:1 for bold ≥24px). White text only on Blue, Purple, Ink, Green, Red. Ink text on Cyan, Lime, Yellow, Orange, Pink, Teal. **Never use color alone:** correct = green + check icon + "Correct" label; incorrect = red + X icon + "Not quite" label; locked = lock icon; selected = thick border + check. Text scales to 130% without breaking layouts. Every icon-only button needs a visible label or accessibility label (annotate it).

## Gamification rules (use these numbers everywhere)
| Action | XP |
|---|---|
| Complete lesson | +50 |
| Complete quiz | +100 (+10 per correct answer) |
| Perfect quiz | +50 bonus |
| Speed bonus (quiz under par time) | +50 |
| Streak bonus (active streak) | +20 |
| Daily mission | +150 |
| Daily challenge | +200 |
| 7-day streak | Achievement badge |

Level 18 needs 3,000 XP to reach level 19. A streak counts when the student completes any learning action in a day. Show "streak at risk" as a friendly nudge, never a threat.

## Sample data (single source of truth, reuse exactly)
- **User:** Emmanuel · Level 18 · 2,450 / 3,000 XP (to next level) · 12-day streak · Free plan.
- **Continue:** Computer Science → Object-Oriented Programming, 68%.
- **Subjects:** Mathematics 24/40 lessons, 60% (avg quiz 78%) · Physics 18/35, 51% (64%) · Computer Science 31/40, 78% (91%) · English (86%).
- **Leaderboard (XP this week, label it):** Alex 2,450 · Sarah 2,180 · Emmanuel 1,980 (3rd).
- **Quiz (Computer Science, OOP):** 20 questions, 17 correct, 3 incorrect → **85%**. Time 12:41. XP earned 340 = 100 completion + 170 correct + 50 speed + 20 streak. Weak topics: Encapsulation, Inheritance.
- **Daily challenge:** 20 questions, Medium, +200 XP, resets in 04:32:12.
- **Premium:** monthly [price], yearly [price] (show "save X%").

## Components (design once, reuse, show all states)
Primary Button · Secondary Button · Subject Card · Lesson Card · Quiz Answer Card · Progress Bar · XP Badge · Streak Badge · Achievement Card · Avatar · Bottom Navigation · Search Bar · AI Chat Bubble · Challenge Card · Leaderboard Row · Premium Card · Stat Card · Flashcard · Modal · Toast.
**States:** Default · Pressed · Selected · Correct · Incorrect · Disabled · Loading (skeleton) · Locked · Completed. Plus at screen level where relevant: Empty, Error with retry, Offline banner, Downloaded, Premium-locked.

---

# BATCH A — Design system board (do this first)
Produce one board showing: color tokens and subject mapping, type scale, spacing/radius/shadow, icon set, illustration and mascot style sheet, and every component above in every applicable state. Also show the tab bar (5 tabs, active = Blue icon + label, inactive = Ink-2) and the three feedback moments as static frames: XP toast, level-up modal, badge-unlock modal. **Stop for approval.**

# BATCH B — First-run flow
1. **Onboarding (4 screens):** (1) "Make learning feel like a game." Student illustration surrounded by XP, stars, trophy, books, badges. (2) "Learn at your own pace." Lessons, progress bars, subject path. (3) "Practice. Level up. Master it." Quiz card, XP reward, streak, level bar. (4) "Let's build your learning journey." CTA **Get Started**. Skip link on 1–3, page dots, one CTA per screen.
2. **Auth:** Welcome, Sign up, Log in, Forgot password (+ "check your email" confirmation). Email, password with show/hide, **Continue with Google**, inline validation errors, loading button state. Use a standard form structure that maps cleanly onto Clerk's Expo components (don't mimic Clerk's own visuals).
3. **Personalization (5 steps, progress dots, back arrow):** "What are you preparing for?" (GCE / HND / School exams / University exams / Other) → "Choose your level" → "Choose your subjects" (multi-select colorful cards with check + border on selection, min 1) → "What's your goal?" (Improve my grades / Prepare for an exam / Learn a new subject / Practice every day) → "Build My Learning Path" with a short generating/loading moment.

# BATCH C — Core learning loop (most important, design Home first)
1. **Home:** "Good morning, Emmanuel 👋". Row: streak badge, level badge, XP. Prominent XP bar "LEVEL 18 · 2,450 / 3,000". **Today's Mission** hero card (complete 1 lesson · answer 20 questions · keep streak alive; +150 XP; CTA **Start Mission**; show per-task checkmarks). **Continue Learning** (Computer Science · OOP · 68% · **Continue**). **Recommended for you** (3 cards from weak topics, scrollable). **Daily Challenge** teaser (timer, difficulty, XP). One hero per scroll; don't crowd the first screen. Also show the "mission complete" state and the "streak at risk" state.
2. **Learn:** title, search ("Search subjects, topics and lessons..."), chips (All · My Subjects · Recommended · Exam Prep), subject cards (icon, name, lessons x/y, %, progress bar) in subject colors. Include empty search result.
3. **Learning path (Computer Science):** vertical game-map path: ✓ Programming Fundamentals, ✓ Variables & Data Types, ✓ Functions, current = Object-Oriented Programming (pulsing, large), then locked Data Structures, Algorithms, Databases. Completed nodes show stars and earned XP. Locked nodes show a lock and "Finish OOP to unlock". Sticky subject header with overall progress.
4. **Lesson:** close/back, segmented progress "Lesson 7 of 12", title "Understanding Inheritance", illustration, short explanation, example, code block (mono, syntax colors that pass contrast), highlighted key-concept callout, bookmark. Sticky CTA **Complete Lesson** (+50 XP). Distraction-free: no tab bar.
5. **Quiz:** "Question 7 / 20", progress bar, live XP earned, soft count-up timer (toggleable, no red flashing), question "What is encapsulation in object-oriented programming?", four answer cards A–D (write real, plausible options), **Check** button. Show all four states: unanswered, selected, correct (check + short explanation sheet + "Continue"), incorrect (X + correct answer revealed + explanation, encouraging copy). Include a "Hint" and "Skip" affordance.
6. **Quiz results:** big **85%**, "Excellent!" with mascot/trophy and light confetti. Stats: 17 correct · 3 incorrect · 12:41 · 340 XP (tap to see the breakdown from the XP table). "Topics to review": Encapsulation, Inheritance. Primary **Review Mistakes**, secondary **Try Again**. Show the level-up modal variant as a follow-up frame.

# BATCH D — Practice hub and AI
1. **Practice hub:** the tab's landing screen. Cards for Daily Challenge (featured), Quizzes, Flashcards, Mistake Bank, Mock Exams (Premium badge), Scan a Question, AI Tutor.
2. **Daily Challenge:** "DAILY CHALLENGE", 20 questions, Medium, +200 XP, countdown 04:32:12, streak bonus row (+20 XP), CTA **Start Challenge**. Show the completed state.
3. **Flashcards:** front "What is polymorphism?" with tap-to-flip, back with answer, buttons **I knew this** / **Need practice** (with icons, not only color), spaced-repetition indicator ("Next review in 3 days", box 1–5), deck progress, completion state.
4. **Mistake Bank:** "My Mistakes", filter chips by subject (Mathematics, Physics, Computer Science), each item shows topic, attempts, last result (✓/✗ with label) and date. CTAs **Practice My Mistakes** (primary), **Generate Correction Quiz** (secondary). Include empty state ("No mistakes yet — nice!").
5. **AI Tutor:** header "AI Tutor 🤖 — Ask me anything you're learning." Chat with student bubble ("Explain recursion like I'm a beginner.") and AI bubble (analogy, short, with a small code/diagram card). Quick-action chips: Explain this · Give me an example · Create a quiz · Summarize · Make flashcards. Input bar with text, **microphone** (show recording state), **Scan Question**. Show typing/loading state, offline state and a free-plan limit nudge.
6. **Question scanner:** camera view with corner-bracket frame, "Take a photo of your question.", shutter, gallery, flash. Then result: detected question, chip "Mathematics → Quadratic Equations", confidence/edit-text option, CTAs **Explain Solution** (primary), **Generate Similar Questions**. Include a "couldn't read this, retake" error state and camera-permission prompt.

# BATCH E — Progress, social, planning
1. **Study Plan:** "My Study Plan", week strip, sessions (MON 6:00 PM Mathematics · TUE 6:00 PM Physics · WED 6:00 PM Computer Science) in subject colors, daily goal, weekly goal rings, study streak, **Generate plan with AI** (primary). Include an empty state and an add-session sheet.
2. **My Progress:** streak, total XP, level; weekly activity bar chart (days, colored by XP, today highlighted); subject performance bars (Mathematics 78 · Physics 64 · Computer Science 91 · English 86, labeled with values, not color-only); stat cards: questions answered, lessons completed, study time, average quiz score. Charts: simple, labeled, tappable for detail.
3. **Achievements:** grid of badges: First 100 Questions, 7 Day Streak, Speed Solver, Quiz Master, 10 Lessons, Perfect Score, Subject Master. Earned = full color. Locked = desaturated + lock + progress ring ("62/100"). Tap opens detail with how-to-earn. Use icons/illustrations for badges, not emoji.
4. **Leaderboard:** "Weekly Leaderboard" (resets Monday). Segmented: Friends · Class · Global. Top 3 podium or rows (Alex 2,450 · Sarah 2,180 · Emmanuel 1,980). **Pinned "You" row** always visible with rank and "+X XP to pass Sarah". Supportive tone; gentle and optional rank changes; option to hide myself from Global.
5. **Community:** "Community", category chips (Mathematics, Physics, Computer Science, Exam Prep), post cards (author avatar + level, title "Can someone explain this physics question?", attachment preview, reactions, like/reply/comment counts, "Solved" tag), second post "Best way to remember SQL joins?". Floating **+** opens a composer (text, attach image, choose subject). Show the post detail with replies and an empty state.
6. **Profile:** avatar, name, Level 18, XP bar, streak, subscription status card (Free → "Upgrade"). List: Achievements, My Subjects, Bookmarks, Study History, Study Plan, Settings. Keep the top screen scannable; details behind rows.
7. **Notifications:** grouped Today/Earlier, unread dot, icon per type: 🔥 "You're one lesson away from maintaining your streak." · 🎯 "Your daily challenge is ready." · 📚 "Continue your Computer Science lesson." · 🏆 "You unlocked a new achievement!" Empty state.

# BATCH F — Premium and polish
1. **Premium:** "Unlock your full potential 🚀". Benefits (icon + one line each): Advanced AI Tutor, AI Question Scanner, Adaptive Learning, Unlimited Mock Exams, Complete Past Papers, AI Study Planner, Advanced Analytics, Offline Learning. Free vs Premium comparison table. Monthly/Yearly toggle with savings badge, local currency, mobile-money note, **Start Premium** CTA, "Restore purchases", cancel-anytime line. Bright Blue→Purple treatment, minimal gold. Tone: valuable, not pushy. Also design a soft paywall bottom sheet used when a free user taps a Premium feature.
2. **Moment frames:** level-up, badge unlock, streak extended (and milestone at 7 days), XP toast, offline banner, generic error.
3. **Consistency pass:** review all screens against Part 0 and list any token, spacing, contrast or sample-data mismatches, then fix them.

---

# Deliverables and process
1. Work in batches, stop after A and after the Home + Quiz + Results frames for approval.
2. Name frames `Area / Screen / State` (e.g. `Practice / Quiz / Correct`). Build components with variants matching the state list and use auto-layout and tokens, not hardcoded values.
3. Annotate each screen with: primary CTA, tap targets, animations (trigger, duration), empty/loading/error behavior.
4. Final handoff: token names as a JSON-ready list, component inventory, and notes for Expo implementation (Reanimated/Lottie for motion, expo-haptics, expo-camera for scanner, Clerk for auth, Stream for community/chat).
5. If something is ambiguous, pick the simplest reasonable option and list it under "Assumptions", don't stop to ask.
