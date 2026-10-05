# BoshPlus: Google Stitch Prompt (v2)

How to use: set Stitch to **Mobile**. Paste PART 1 first, with the Bosh owl image attached as a reference.
Then paste each batch (PART 2 → PART 10) as its own generation. After each batch, refine with short edits
such as "make cards rounder" or "use the same owl as before". Stitch makes static screens, so animation notes
describe the key frames to draw (pressed, correct, wrong, celebration). Build the motion in code.

---

## PART 1: BRAND + DESIGN SYSTEM (paste first)

```text
Design BoshPlus 🇨🇲, a premium, game-like exam-prep mobile app for students in Cameroon preparing for GCE O/L, GCE A/L, HND and BTS.
Tagline: "Study smarter. Level up. Pass with confidence."

PRODUCT PRINCIPLE
This is NOT a PDF library. The loop is: open app → see today's quest → study → answer questions → earn XP → level up → raise mastery → beat challenges → pass the exam.
Every screen points to ONE obvious next learning action (a single primary CTA). Gamification must reward real studying (questions answered, topics mastered), not just opening the app.

VISUAL PERSONALITY
Bright, energetic, friendly, premium. Duolingo-style motivation, fintech-grade polish, a game HUD feel. Clean and confident, never childish, never cluttered. Lots of white space, ONE hero element per screen. Do not copy any existing app.

COLOR TOKENS
- Primary Bosh Purple #6C4CF1 (deep shade #4B2FC4 for pressed/3D edges)
- Electric Blue #3B82F6
- Accent Yellow #FFD93D (XP, rewards, highlights)
- Success Green #22C55E · Warning Orange #FF9F43 · Error Coral #FF5C5C
- Background #F8F9FF · Card #FFFFFF · Text Navy #172033 · Muted text #6B7494 · Border #E8EBFA
- Gradients ONLY for hero moments: Purple→Blue (countdown, level-up), Yellow→Orange (XP/streak), Blue→Cyan (progress), Purple→Pink (challenges/boss). Everything else stays flat.
- Dark navy (#12162B) full-bleed only for celebration screens (level-up, boss victory).

TYPOGRAPHY
Plus Jakarta Sans. Display numerals 40–64px ExtraBold for XP, scores, countdowns ("47 DAYS"). H1 28, H2 20, body 15–16, caption 13 (never below 13). Short, punchy copy.

SHAPE, DEPTH, SPACING
- 8pt grid, 20px screen gutters, 16–24px card radius, pill chips/tabs.
- Soft purple-tinted shadows (e.g. 0 8px 24px rgba(108,76,241,0.12)) plus a 1px #E8EBFA border.
- Chunky 3D buttons: 56px high, a 4px darker bottom edge so they look pressable. Secondary = white with purple border. Draw a pressed state.
- Touch targets ≥48px. Safe-area aware layouts. Works from 360px to 430px wide.

PERSISTENT HUD
Main-tab screens have a compact top bar with: 🔥 streak count, ⚡ XP total, and a level badge (Lv 18). The bottom nav has 5 tabs (Home, Learn, Practice, Challenges, Profile). The active tab shows a filled icon inside a bright purple pill with a label. Inactive tabs are outline icons in muted text.

MASCOT: BOSH THE OWL (keep it IDENTICAL on every screen)
Round, chubby purple owl (#6C4CF1 body, lighter belly), big glossy white eyes with navy pupils, small yellow beak, tiny graduation cap with a yellow tassel, small wings. Friendly, clever, slightly cheeky. Use the attached reference image if provided.
Expressions: happy, excited, thinking (wing on chin), celebrating (wings up, confetti), confused (head tilt, "?"), encouraging (thumbs-up wing), champion (gold crown + trophy).
Use Bosh for: onboarding, empty states, AI tutor, celebrations, encouragement after wrong answers, boss battles, exam completion.

GAME LANGUAGE (use consistently)
XP chips (yellow pill, ⚡ "+100 XP"), levels, streak flame, quest checklists, badges (locked = grayscale + lock icon), mastery rings, boss HP bars, leaderboards, confetti on wins.
Tone: encouraging and warm. Wrong answers get "Almost! Here's why…", never shaming. Competition is friendly.

CAMEROON CONTEXT
- Bilingual-friendly (English first, French-ready labels).
- Realistic local content: GCE Board syllabus topics, Cameroonian student names (Emmanuel, Sarah, Junior, Aïcha, Brice, Nadège), schools in Douala/Yaoundé/Bamenda/Buea, and prices in FCFA.
- Data-light feel: show an "Offline ready" badge and a small download icon where relevant.

ACCESSIBILITY
Text contrast ≥4.5:1. Never rely on color alone (pair green/red with ✓/✕ icons and labels). Clear icons with labels. Large tap targets.

AVOID
Generic Material UI look, flat boring white screens, gradients everywhere, dense dashboards, walls of text, childish cartoon excess, stock-photo students.
```

---

## PART 2: ENTRY FLOW (Splash, Onboarding, Auth)

```text
Using the BoshPlus design system, design these mobile screens:

1. SPLASH: centered Bosh owl on a Purple→Blue gradient with a soft glow ring and small floating stars/sparkles. Below: "BoshPlus" wordmark, tagline "Study smarter. Level up."
2. ONBOARDING 1: illustration of Bosh studying with books. Title "Your exam journey starts here." Subtitle "Prepare smarter for GCE O/L, GCE A/L, HND and BTS." Button "Get Started". Page dots, "Skip" top-right.
3. ONBOARDING 2: a mini game-dashboard mockup (XP bar, quest checklist, streak flame). Title "Turn studying into a game." Subtitle "Earn XP, complete quests, maintain streaks and unlock achievements."
4. ONBOARDING 3: AI chat bubble plus a timetable card. Title "Your personal study coach." Subtitle "BoshPlus adapts your study plan to your strengths and weaknesses."
5. ONBOARDING 4: Bosh celebrating with confetti. Title "Ready to level up?" Button "Create My Account", with a secondary "I already have an account".
6. SIGN UP: Full name, Email, Password (show/hide), Confirm password, a "Create Account" 3D button, a "or continue with" divider, Google and Apple buttons, "Already have an account? Log In".
7. LOG IN: Email, Password, "Forgot password?", "Log In", Google/Apple, "New here? Sign Up". Include a small Bosh peeking above the form and one error state.
```

---

## PART 3: PERSONALISATION SETUP (5 steps)

```text
Design a 5-step setup flow. Each step has a segmented "Step X of 5" progress bar, a back arrow, and a Bosh bubble giving a short tip. Bottom: a fixed "Continue" button (disabled until the step is valid).

1. CHOOSE EXAMINATION: 4 large cards (🎓 GCE Ordinary Level, 🎓 GCE Advanced Level, 🎓 HND, 🎓 BTS). Draw the selected state: purple border, check badge, slight lift, tinted fill.
2. CHOOSE SUBJECTS: multi-select grid of subject cards with icons (Mathematics, English, Physics, Chemistry, Biology, Computer Science, Economics, Literature, Geography, History). Show a "3 selected" counter.
3. EXAM DATE: a beautiful month calendar with the chosen date in a purple circle, and a hero banner "Your exam is 47 days away" with a big "47".
4. STUDY AVAILABILITY: selectable pill cards (30 min/day, 1 hour/day, 2 hours/day, 3 hours/day, 4+ hours/day), each with a small hint ("Light", "Steady", "Serious", "Champion").
5. CONFIDENCE: per subject, "How confident are you?" with a 1–5 slider/emoji scale. Bosh's expression reacts to the level (1 = encouraging, 5 = champion).

Final: "Build My Study Plan" button, then a loading screen with a thinking Bosh, an animated progress bar and the text "Bosh is building your personalized plan…", with rotating checks ("Analysing your subjects ✓", "Scheduling sessions ✓").
```

---

## PART 4: HOME DASHBOARD (most important screen; refine this first)

```text
Design the HOME screen. It must make the student want to start studying in one tap.

Top bar: "Good morning, Emmanuel 👋" with a small Bosh avatar, plus the HUD (🔥 14, ⚡ 12,840, Lv 18).

1. HERO COUNTDOWN CARD (Purple→Blue gradient): "GCE A/L", giant "47 DAYS", caption "until your exam", a "78% exam readiness" progress ring, and a white 3D "Continue Studying" button. Bosh peeks from the card corner.
2. TODAY'S QUESTS card: header "Today's Quests · 2/4 completed" with a progress bar and 4 rows with animated-style checkboxes:
   ✅ Complete Mathematics lesson +100 XP · ✅ Answer 15 questions +150 XP · ☐ Revise Calculus +100 XP · ☐ Complete daily challenge +250 XP.
   Add a chest/reward icon at the end of the bar.
3. STREAK CARD (Yellow→Orange): big 🔥, "14 DAY STREAK", "Keep it going!", with Mon–Sun dots (completed days filled).
4. SUBJECT PROGRESS: horizontal scrolling cards, each with a mini ring: Mathematics 82%, Physics 71%, Computer Science 88%.
5. DAILY CHALLENGE CARD (Purple→Pink): "⚔️ DAILY CHALLENGE", "Can you score 10/10?", reward "+300 XP", countdown "23h 42m left", button "Start Challenge".
Bottom nav with Home active. Leave generous spacing; this must not feel crowded.
```

---

## PART 5: LEARN + AI TUTOR

```text
Design these screens:

1. LEARN: title "Learn", search bar "Search a topic…", tabs My Subjects / Explore. Subject cards, each with an icon, mastery %, a progress bar, "24 topics", "Current topic: Calculus", and an "⚡ 450 XP available" chip.
2. SUBJECT DETAIL (Mathematics): a large circular mastery ring "82%". Topic list: Algebra 94%, Functions 76%, Trigonometry 81%, Calculus 61% (orange ⚠ "Needs work" label), Probability 84%, each with a mini progress bar and a lock/star state. Sticky "Continue Learning" button.
3. TOPIC LESSON (Calculus): a lesson header with progress dots, then an illustration card, a formula card (d/dx xⁿ = nxⁿ⁻¹), a worked example with steps, and an "Interactive explanation" slider card. Bottom "Quick Check" card: "What is the derivative of x²?" with A. x · B. 2x · C. x² · D. 2. Draw 3 states: unanswered, correct (green ✓, "+20 XP" popup, happy Bosh) and wrong (coral ✕, soft message "Almost! Remember the power rule").
4. AI TUTOR landing "Ask Bosh 🦉": a large friendly Bosh, "What do you want to learn today?", suggestion chips (Explain Calculus, Quiz me on Physics, Help with this question, Create flashcards, Summarize this topic).
5. AI CHAT: the student bubble "I don't understand integration." Bosh reply with a short intro, an equation card (∫ xⁿ dx = xⁿ⁺¹/(n+1) + C), a numbered step-by-step example, and a "Try one yourself" mini-question card. Input bar "Ask Bosh anything…" with 📷 Scan, 🎤 Voice, 📎 Attach and a send button.
6. SCAN & SOLVE: a camera view with a dimmed overlay and a bright corner-bracket frame, the instruction "Take a clear photo of your question.", a shutter button, and gallery/flash icons. Next, a result screen with the recognized question text in a card and 3 buttons: Solve / Explain / Give me a hint.
```

---

## PART 6: PRACTICE + EXAMS

```text
Design these screens:

1. PRACTICE HUB: title "Practice". A 2-column grid of colorful cards: Quick Quiz (10 questions · +150 XP), Past Questions (O/L · A/L · HND · BTS), Mock Exams (Full exam simulation), Mistake Bank (Review questions you've gotten wrong, with a "27" badge), plus a wide "Scan & Solve" card.
2. PAST PAPERS: title "Past Questions" with filter chips Exam, Subject, Year, Paper (set to GCE A/L · Mathematics · 2024 · Paper 1). Paper cards show a year badge, subject, paper, duration, a difficulty badge (Easy/Medium/Hard with icon), a status (Not started / In progress 40% / Completed 78%), an "Offline" badge, and actions View / Practice / Download.
3. PDF VIEWER: a distraction-free reader with a back arrow, the title "2024 Mathematics Paper 1", a zoom control, "Page 3 / 12", bookmark and download icons. Fixed bottom 3D button "Start Practice Mode".
4. MOCK EXAM: ultra-clean and focused. Header "GCE A/L Mathematics", a timer "01:42:35" (turns orange when low), "Question 12", progress "12 / 40" with a thin bar, the question card, options A–D as large tap cards (draw the selected state), and a bottom bar with Previous / Mark for Review / Next. A question-grid shortcut icon at the top.
5. MOCK RESULTS: a confetti burst and champion Bosh. "GREAT JOB! 🎉", a 78% score ring, a "+850 XP" gold chip, stats (Correct 31 ✓ · Wrong 9 ✕ · Time 1h 36m), Weak Areas chips (Calculus, Probability, Functions), and buttons "Review Mistakes" (primary) and "Update My Study Plan" (secondary).
6. MY MISTAKES: title "My Mistakes", grouped subjects (Mathematics 14, Physics 8, Computer Science 5). Each mistake card has a topic tag, the original question, "Your answer" (coral ✕), "Correct answer" (green ✓), a short explanation, and a "Practice Again" button.
7. FLASHCARDS: a large flip card, front "What is Ohm's Law?" with "Tap to flip", back "V = IR" with a short note. Spaced-repetition buttons 😕 Hard (coral) / 🙂 Good (blue) / 😎 Easy (green), showing the next review time under each ("1 day", "3 days", "7 days"). A deck progress bar at the top.
```

---

## PART 7: GAMIFICATION (make these feel like a real game)

```text
Design these highly gamified screens:

1. PROFILE: header with a Bosh avatar in a decorative frame, name "Emmanuel", "LEVEL 18", "12,840 XP" with a progress bar to Level 19 ("660 XP to go"), and stats row (🔥 14 streak, 🏆 Rank #3, 📝 8 papers). Achievements grid (🔥 7 Day Streak, 📚 Bookworm, 🧠 Brain Mode, ⚡ Speed Demon, 📝 Paper Crusher, 👑 GCE Master): unlocked are colorful with glow, locked are dimmed with a lock. Shortcut rows: Exam Readiness, Statistics, Downloads, Premium, Settings.
2. ACHIEVEMENT DETAIL (bottom sheet or screen): a large glowing animated-style badge "PAPER CRUSHER", "Complete 10 past papers.", progress "8 / 10" with a bar, reward "+500 XP", and a "Practice a paper" button.
3. LEVEL-UP: full-screen, dark navy with a purple glow, confetti and floating "+XP" particles. Champion Bosh with a crown, "LEVEL UP! 🎉", a giant glowing "19", reward cards (New Profile Frame, 250 XP Bonus), and a "Continue" button.
4. CHALLENGES: title "Challenges" with tabs Daily / Weekly / Friends. DAILY card: "Complete 15 Mathematics questions", progress 9/15, +250 XP, "23h 42m remaining". WEEKLY card: checklist (5 study sessions 3/5, 3 quizzes 1/3, 1 mock exam 0/1) and +1,000 XP with a chest icon. Add a "Boss Battles" shelf (Calculus Boss 👹, Mechanics Boss, Probability Boss).
5. BOSS BATTLE: a cartoon "CALCULUS BOSS 👹" at the top (a menacing but friendly monster made of integrals), a segmented HP bar "100 / 100", then a question card with 4 answers, a combo/streak counter, and Bosh cheering in the corner. Draw 3 states: (a) correct, the boss is hit with damage "-20" and a drop in the HP bar; (b) wrong, an encouraging Bosh "You've got this, try the next one!"; (c) victory "BOSS DEFEATED! 🏆", Calculus Mastery 87%, "+500 XP", champion Bosh.
6. LEADERBOARD 🏆: tabs Global / Friends / School / Class, a "This week" XP toggle. A top-3 podium (🥇 Sarah, 🥈 Junior, 🥉 Emmanuel with avatars and XP), then ranked rows with a highlighted "You" row. Friendly footer: "Keep studying to climb! 🦉".
```

---

## PART 8: PLANNER + ANALYTICS

```text
Design these screens:

1. MY STUDY PLAN: a Day / Week / Month toggle, a week strip with today highlighted, and a timeline for MONDAY: 08:00 Mathematics · Calculus +100 XP; 14:00 Physics · Mechanics +100 XP; 20:00 Past Questions · Mathematics 2024 +150 XP. Each block is color-coded by subject with a drag handle, a "Reschedule" action, and a "Start" button on the next session. Also draw the month view.
2. ADAPTIVE PLAN: "Bosh updated your plan 🦉" with a thinking Bosh, a message bubble "You've been struggling with Calculus, so I've added two extra revision sessions this week.", a side-by-side Original plan vs Updated plan with the new sessions highlighted in yellow, and "Accept New Plan" plus "Keep my plan".
3. EXAM READINESS: a large "78%" gradient ring, "Exam Readiness", a breakdown with progress bars (Syllabus Coverage 82%, Practice 71%, Past Papers 64%, Mock Exams 78%, Consistency 91%), "Recommended Focus" numbered 1. Calculus 2. Probability 3. Mechanics, and a "Start Recommended Revision" button.
4. ANALYTICS: bright, clean charts: a weekly study-time bar chart, a questions-answered counter, an average-score card with a trend arrow, a topic-mastery radar or bars, a past-paper score line chart and a streak calendar. Use only palette colors with clear labels.
5. STUDY SESSION: a big timer ring "24:35", topic "Calculus", buttons Pause / Complete / End Session, and a Bosh bubble with a motivational message ("Focus mode on! 🦉"). Completion state: "SESSION COMPLETE 🎉", "+100 XP", "🔥 Streak maintained", and a "Next session" button.
```

---

## PART 9: UTILITIES

```text
Design these screens:

1. NOTIFICATIONS: an inbox with emoji-led items grouped Today / Earlier: "🔥 Your 14-day streak is alive!", "🦉 Bosh updated your study plan.", "🎯 Your weekly goal is 80% complete.", "⚔️ A new challenge is available.", "🏆 You unlocked an achievement." Unread dot, swipe to dismiss.
2. OFFLINE DOWNLOADS: category tabs (Past Papers, Lessons, Flashcards, Quizzes), a storage bar "1.2 GB of 4 GB used", download rows with green "Offline" badges, size, and a delete icon. Tip: "Save data. Download on Wi-Fi."
3. PREMIUM "Unlock BoshPlus Premium ✨": a bright gradient hero with champion Bosh, a benefits checklist (Unlimited AI Tutor, Full Past Paper Library, AI Mock Exams, Advanced Analytics, Unlimited Flashcards, Adaptive Study Plans, Offline Downloads, Detailed Solutions), a Monthly / Yearly toggle with a "Save 40%" tag in FCFA (e.g. 2,500 FCFA/month, 18,000 FCFA/year), payment hints (MTN MoMo, Orange Money, Card), and an "Upgrade to Premium" button.
4. SETTINGS: grouped rows with icons: Account, Notifications, Study Preferences, Appearance (toggle), Downloads, Privacy, Help & Support, Subscription, and a coral "Log Out". Include toggle switches and a language selector (English / Français).
```

---

## PART 10: STATES + COMPONENT SHEET

```text
Design a BoshPlus component and states sheet, plus these screens:

COMPONENTS: primary/secondary/icon buttons (default, pressed, disabled), bottom nav, top bar, cards, linear and circular progress, XP chip, streak badge, achievement badge (locked/unlocked), subject card, quiz card, question card, challenge card, leaderboard row, tabs, chips, toggle, search bar, dropdown, bottom sheet, modal, toast (success / XP earned / error).

EMPTY STATES (each with a Bosh illustration, one friendly line, and a CTA):
- No study sessions: "Nothing planned yet. Let's build your day!"
- No mistakes: celebrating Bosh, "Zero mistakes. Legend! 🎉"
- No downloaded papers: "Download papers to study without data."
- No achievements yet: "Your first badge is one quiz away."
- No notifications: "All caught up. Bosh is napping. 😴"

LOADING: shimmer skeleton versions of Home, a subject-card list, and a quiz question. Never leave a blank screen.

ERROR: a confused Bosh. "Oops! Bosh hit a problem. 🦉", "Check your internet connection and try again.", a "Try Again" button, and an "Offline? Open downloads" link.
```
