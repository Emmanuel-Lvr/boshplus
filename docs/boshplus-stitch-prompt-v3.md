# BoshPlus: Google Stitch Prompt (v3, every screen and function of the app as built)

How to use: set Stitch to **Mobile** (iPhone 15 Pro size, 393 x 852). Paste PART 1 first, with the Professor Ollie owl image attached as a reference.
Then paste each batch (PART 2 to PART 16) as its own generation, in order. After each batch, refine with short edits such as
"same owl as before" or "make cards rounder". Ask for light mode first, then say "now the dark-mode version of the same screens".
Stitch makes static screens, so motion is described as key frames (pressed, correct, wrong, celebration).

---

## PART 1: BRAND + DESIGN SYSTEM (paste first)

```text
Design BoshPlus, a game-like exam-prep mobile app for students in Cameroon preparing for GCE O Level, GCE A Level, HND and BTS.
Tagline: "Study smarter. Level up. Pass with confidence."
Mascot: Professor Ollie, a friendly blue owl with a graduation cap, big round glasses and an open book. He appears as a guide, never as decoration.

PRODUCT LOOP
Open the app, see today's goal, study a short lesson, answer questions, earn XP, keep the streak, level up, pass the exam.
Every screen shows ONE obvious next action. Rewards come from real studying (lessons done, questions answered, minutes studied).

LOOK AND FEEL
Friendly, bright, confident. Duolingo-like motivation with a clean fintech polish. Chunky tactile buttons and cards with a 3-4px darker bottom edge that sinks when pressed.
Lots of white space, one hero element per screen, rounded corners (16-28px). Never childish, never cluttered. Not a copy of any existing app.

COLOR TOKENS (light)
- Primary indigo #183CE6, bright primary #3D5AFE (buttons, active states, progress)
- Tertiary violet #5E25E1 (AI, community, challenges)
- Reward yellow #FDC73A with dark text #6F5400 (XP, badges)
- Streak orange #FF8F1F · Success green #16A34A · Error #BA1A1A · Rose #F43F5E for wrong answers
- Background #FBF8FF, card white #FFFFFF, text #191930, muted text #5A5B73, borders #C5C5D9
- Gradients only for hero moments (level card bar: blue to violet; celebration backgrounds).
COLOR TOKENS (dark): deep navy-violet canvas #12121F, cards one step lighter #1C1C30, lifted accents (primary #8B9BFF), white text. Every screen needs a matching dark version.

TYPOGRAPHY
Nunito Sans. Display numerals 28-56 ExtraBold for XP, scores, countdowns. Headline 20-24, body 15-16, label 12-14 (nothing below 12). Short, punchy, encouraging copy in plain English (a French version exists for every screen).

COMPONENTS (reuse everywhere)
- Chunky primary button 52-56px high with a darker bottom edge; secondary soft button; text button.
- Answer tile: letter badge (A-D), 4 states: default, selected (blue tint), correct (green tint + check), wrong (rose tint + cross).
- Progress bar (rounded, glossy, gradient), segmented lesson progress, circular score ring, level ring.
- Chips, pill badges, stat tiles (icon, big number, label), grouped list card with icon tiles + chevrons, toggle rows.
- Bottom floating pill tab bar with 5 tabs: Home, Learn, Practice, Papers, Profile (active tab = tinted pill with label).
- Floating Professor Ollie button (bottom right, above the tab bar) that opens the AI tutor.
- Header: logo + streak flame chip + level chip + notification bell + settings gear (avatar on Home).
- Bottom sheets with a drag handle, dialogs with two big buttons, toasts.
Touch targets at least 44px. Icons: rounded Material Symbols style.
```

---

## PART 2: FIRST LAUNCH AND ONBOARDING (user flow start)

```text
Using the BoshPlus system, design the onboarding flow as 11 screens with a thin step progress bar and a back arrow on each:
1. Splash: Ollie centred on a soft background, "BoshPlus" wordmark, 3-second animated hand-off.
2. Welcome journey (3 swipeable cards with dots): "Learn in short lessons", "Practice with questions checked twice", "Level up and keep your streak". Primary "Get started", text button "I already have an account".
3. Choose your path: four big selectable cards: GCE Ordinary Level, GCE Advanced Level, HND, BTS (each with an icon, one-line description, selected state with check).
4. Choose your year or level: chips such as Form 3, Form 4, Form 5, Lower Sixth, Upper Sixth (changes by path).
5. Choose your specialty (HND and BTS only): searchable list of specialties grouped by field.
6. Choose your subjects (GCE): grid of subject cards with icon, name and code (Mathematics, Physics, Chemistry, Biology, Computer Science, ICT, Economics, English...), multi-select with a counter "4 selected", sticky "Continue".
7. Your exam: pick the exam session date chips (No date, May, June, July) with a live countdown preview "227 days to go".
8. Your status: "Student in school", "Private candidate", "Repeating the exam".
9. Choose your avatar: grid of 12 friendly owl and student avatars, one selected with a ring, "Continue".
10. Create your account: name, email, password, "Create account" primary button, divider, "Continue with Google", link "Log in". Small privacy note.
11. Log in: email, password, "Forgot password", primary button, link to sign up.
Show the flow arrows between screens (a flow diagram frame at the end).
```

---

## PART 3: HOME TAB

```text
Design the Home tab (signed-in, light mode, then dark):
- Header: logo, streak flame chip "1", level chip "Lv 4", round avatar button, notification bell with a small red unread badge.
- Hero card: Professor Ollie in a circle with a level label under him, a speech bubble with a mood badge ("On a roll") and a short message "Good afternoon, Ada! Nice start! 1 quest left on today's board.", and a countdown line "227 days to your GCE A/L exam".
- Three stat tiles: streak (orange), rank title (violet), total XP (yellow) with a small line under each.
- Level card: level number badge, rank title with a rank medal, progress bar, "230 / 250 XP this level", "+20 XP to Level 5".
- "Today" card: big minutes studied "3 of 25 min", progress bar, chips "6 to review" and "Exam in 227 days", primary button "Review cards", small "Plan" link.
- Daily Quest Board: 3 quest rows (Complete 1 lesson, Answer 20 practice questions, Keep the streak) each with an icon tile, progress "6/20", done state struck through with a green check; "resets in 4h 32m"; primary "Continue".
- "Quick power-ups" horizontal cards: subject chip, title, minutes, XP, chevron (weak spots flagged).
- Floating Ollie button and the floating tab bar.
Also draw: first-day empty state (no streak yet), streak-at-risk state (sleepy Ollie, orange warning), all-quests-done state (trophy Ollie, "Mission complete").
```

---

## PART 4: LEARN TAB AND LESSONS

```text
Design the Learn tab and the lesson experience:
1. Learn tab: course header (subject, level), overall progress, a vertical winding learning path of round lesson nodes grouped in units, with states: done (green check, stars), current (pulsing, "Start"), locked (grey lock). Unit banners between groups with a title and a short blurb. Search icon at the top.
2. Unit detail sheet: lessons list with minutes and XP, "Unit test" button.
3. Lesson reader: segmented progress at the top, close button, content blocks: text, highlighted definition box, formula box with centred lines, worked example card (question, numbered steps, answer), takeaway box with a lightbulb, and an inline "quick check" multiple-choice with instant feedback (right/wrong message). Sticky "Continue" button.
4. Lesson complete: confetti, Ollie celebrating, "+30 XP", stars, "Take the quiz" primary, "Back to path" secondary.
5. Lesson quiz and unit test use the Quiz screens in PART 5.
6. Revision flashcards ("Revise"): a due-cards counter, a big flip card (question front, answer back), four rating buttons Again / Hard / Good / Easy with next-review times, and a session summary.
```

---

## PART 5: QUIZ AND DAILY PRACTICE

```text
Design the quiz screens (used by lesson quizzes, daily practice and the Practice tab):
1. Question screen: top bar with close X, segmented progress, heart or combo counter, question card, four answer tiles A-D, a "Hint" chip, sticky "Check" button (disabled until an answer is chosen).
2. Answer feedback bottom sheet: correct (green, "Correct! +10 XP", combo chip) and wrong (rose, "Not quite", the right answer, a short explanation, "Explain with Professor Ollie" button), with a "Continue" button. Show the answer tile states.
3. Image question (a diagram) and a maths question with formula text.
4. Quiz results: score ring "4/5", Ollie reaction matching the score, XP earned, accuracy, "Review mistakes", "Practice again", "Done".
5. Mistakes notebook: list of wrong questions with subject chips, tap to retry, "Clear when mastered".
6. Daily practice entry card and "streak kept" popup.
```

---

## PART 6: PRACTICE TAB, TOPIC PRACTICE AND PAST PAPERS

```text
Design the Practice area:
1. Practice tab: a daily challenge hero card, weekly XP mini chart, "Topic Practice (AI)" card with an AI badge, "Past papers" card, "Mistakes" card with a count, "Revise" card with due cards.
2. Topic Practice picker: Ollie intro card, chips "5 questions - Checked twice - About 5 min", search bar ("Search a topic, or type your own"), a "Continue practising" row, subject chips, topic cards with a small area label above the topic name, a short description and either a "New" tag or a best score pill like "4/5".
3. Writing screen: thinking Ollie, two steps "Writing your questions" then "Solving each one again to check it".
4. Topic quiz (5 questions) with a row of dots showing right or wrong, then results with a "Your answers" list that expands to show the right answer and an explanation, "Go through my mistakes with Professor Ollie".
5. Past papers (Papers tab): filter chips (year, subject, paper), list of papers with title, year, duration, question count, best score; paper detail with "Start timed paper" and "Practice mode"; timed paper screen with a countdown timer and question navigator grid; paper results with a score ring, per-section breakdown and "Review answers".
6. HND papers list and HND paper viewer: specialty header, paper cards, a PDF-like reading view.
```

---

## PART 7: AI TUTOR (PROFESSOR OLLIE) AND SCANNER

```text
Design the AI tutor:
1. Chat screen: header with Ollie avatar and "Professor Ollie" with a green online dot, chat bubbles (student on the right in blue, Ollie on the left in white), step-by-step answers with formula boxes, quick reply chips ("Explain simpler", "Give me an example", "Quiz me"), a read-aloud speaker button on each answer with a Stop button, typing indicator, an input bar with a camera (scan) button, a microphone button and send.
2. "Before you use AI" consent dialog with "Not now" and "I agree".
3. Scanner: camera viewfinder with a corner frame, shutter button, gallery button, then a preview with a cropped question photo and "Ask Ollie".
4. Ask a question to the community (see PART 9) opened from the tutor via "Ask other students".
5. Daily limit reached dialog (when free limits apply) with "See Premium" and "Not now".
```

---

## PART 8: PROFILE, ACADEMIC PROFILE AND PLAN

```text
Design the Profile area:
1. Profile tab: header, a profile card (avatar with a pencil to change it, name, rank, level progress, plan badge "Free Plan - See Premium"), "Academic profile" link card, "Community" link card with a "3 new" badge, "Study Tools" link card, "Study time" link card, a Weekly Study Activity bar chart (Mon-Sun, today highlighted, tooltip chip), a 2x2 stat grid (Questions, Lessons done, Best streak, Accuracy), "Subject mastery" rows with a score and a progress bar and a "Needs work" tag, a Badges row (First Lesson earned, 7-Day Streak 4/7, 100 Solved 12/100, Quiz Master 5/50), and a "Settings" card.
2. Avatar picker bottom sheet.
3. Academic profile: path card, exam date chips, daily goal, subject chips with "Edit subjects", "Study plan" row, "Change academic path" with a warning.
4. Change path wizard (same cards as onboarding steps) with a confirmation dialog explaining progress is replaced.
5. Study plan: countdown hero (days left, phase "Foundation / Revision / Exam"), a weekly pace line, a week-by-week list of topics with checkboxes.
6. Study time: a GitHub-style heat map of 26 weeks, a month calendar, a weekly goal ring with +/- 30 minute buttons, a best-day note, a manual "I studied 45 min" entry and a daily note.
```

---

## PART 9: COMMUNITY, LEAGUE AND STUDY ROOMS

```text
Design the community features:
1. Community tab: segmented control Forum / Weekly League / Rooms.
2. Forum: filter chips by subject, question cards (title, short text, subject chip, replies count, "answered" check, time ago), "Ask a question" floating button, empty state.
3. Question detail (discussion): the question, answer cards with upvotes and a green "Chosen answer" tag, reply input, report menu, a moderation notice.
4. Ask a question form: subject picker, title, details, photo attach, "Post", a short rules note.
5. Weekly League: opt-in card ("Join this week's league"), then a ranked list (rank, avatar, name, XP) with the student's row highlighted, a countdown to the week reset, promotion and demotion zones in green and red.
6. Study Room: "Start a room" with a duration picker, "Join with a code" with a 6-character field; a live room with a big shared countdown ring, avatars of members around it, preset cheer buttons (thumbs up, fire, clap) and "Leave room"; solo mode.
7. Moderation (owner only): report queue cards with Approve, Remove, Ban buttons.
8. Notifications inbox (bell): grouped by day, rows with icon tiles (reply, chosen answer, streak, league), unread dots, "Mark all read", reminder settings card, empty state.
```

---

## PART 10: STUDY TOOLS AND CODE PLAYGROUND

```text
Design the Study Tools toolbox (opened from Profile):
1. Toolbox home: grid of tool cards with colored icon tiles: Scientific calculator, Periodic table, Unit converter, Formula sheets, Graph plotter, Chemistry toolkit, Code playground, Study Lab.
2. Scientific calculator: display with history, function keys (sin, cos, log, ln, x^y, sqrt, pi), degree/radian toggle, chunky key grid.
3. Periodic table: coloured category grid, tap an element for a detail sheet (name, number, mass, electron configuration, group, uses); category filter chips; search.
4. Unit converter: category tabs, two big input fields with unit pickers and a swap button.
5. Formula sheets: subject list, formula cards with title and lines, copy button, favourite star.
6. Graph plotter: equation input with a keyboard row, a pannable grid canvas with curves in different colors, zoom buttons, a table of values.
7. Chemistry toolkit: equation balancer, molar mass calculator, mole converter.
8. Study Lab: rank hero (title, XP), daily trial card, quests list, a chest to open, badges grid.
9. Code Playground ("BoshPlus Codes"): language tabs (JavaScript, Python, Web), code editor with line numbers and a keyboard shortcut row, Run button and a console output panel, "Predict the output" and "Arrange the code" game screens, and a coding challenges list (title, difficulty, 10 XP, done check) with a challenge screen showing test cases and pass or fail results.
```

---

## PART 11: SETTINGS

```text
Design Settings as a hub with grouped rows (icon tile, title, current value, chevron):
- Top profile card (avatar, name, level).
- ACCOUNT: Account and backup (On this phone), Academic profile (GCE A/L).
- PREFERENCES: Alerts and reminders (On), Study and tutor (Hints first), Voice and sounds (On), Language (English).
- PRIVACY: AI and privacy (Off).
- HELP AND LEGAL: About BoshPlus (Version 1.0.0), Contact us.
- OWNER: Moderation (only for the owner).
Then the sub-screens in the same style:
1. Account and backup: signed-in email, "Back up now" with last backup time, "Back up my chats" toggle, Log out, a red Danger zone "Delete my account" with a confirm dialog.
2. Alerts: study reminder toggle with time chips, streak alert toggle, phone alerts about your questions toggle, a permission note.
3. Study and tutor: hints first vs direct answers choice rows, daily goal.
4. Voice and sounds: natural voice toggle, "Your phone's voice" info with a "Hear it" button, sound effects toggle.
5. Language: English and French choice rows with a check.
6. AI and privacy: AI features toggle, anonymous usage statistics toggle, "Delete my AI chats and scans" (red), Privacy Policy link.
7. About: version, Terms, Privacy Policy, licences. Legal pages: an intro card "Last updated" and numbered section cards.
```

---

## PART 12: PREMIUM

```text
Design Premium:
1. Premium page: hero with Ollie wearing a crown, benefit list with check icons (unlimited AI practice, unlimited tutor questions, all past papers, no limits), a plan selector (monthly, termly, yearly with a "Best value" tag), a big "Go Premium" button, restore purchase link, and honest small print.
2. Paywall: a transparent bottom-sheet modal shown when a free limit is reached, with the same benefits and "Maybe later".
3. Premium badge states on the profile.
```

---

## PART 13: CELEBRATIONS AND SPECIAL SCREENS

```text
Design the full-screen celebration moments on a dark navy background with confetti and glowing gradients:
1. Level up: big level number, new rank medal, Ollie jumping, "+Bonus XP", "Continue".
2. Streak milestone (every 5 days): huge flame with the day count, a themed Ollie, a weekly calendar with checks, "Share" and "Continue".
3. Weekly study goal reached and best-day celebration: a transparent modal over Home with Ollie, a ring completing, minutes studied.
4. Streak freeze used: an ice-blue card "Your streak was saved", freezes left counter.
5. Quest complete chest: a chest opening with XP and a badge reward.
6. Empty states and errors for every list (friendly Ollie, one sentence, one button), offline banner, loading skeletons.
```

---

## PART 14: USER FLOW MAP (paste last)

```text
Create a user-flow diagram for BoshPlus showing how all the screens above connect, with arrows and labels:
FIRST RUN: Splash > Welcome > Path > Year > (Specialty for HND/BTS | Subjects for GCE) > Exam date > Status > Avatar > Create account > Home. Log-in path: Splash > Log in > Home.
MAIN LOOP: Home > Today card / Quest board > Lesson (Learn) > Lesson complete > Lesson quiz > Results > XP + streak update > Home.
PRACTICE: Practice tab > Topic Practice > Pick topic > Writing > Quiz > Results > Practice again / Mistakes / Tutor. Past papers: Papers tab > Paper > Timed paper > Results > Review.
TUTOR: floating Ollie (any screen) > Tutor chat > Scanner / Voice > Ask community.
PROFILE: Profile > Academic profile > Study plan / Change path; Profile > Study time; Profile > Study Tools > each tool; Profile > Community > Forum / League / Rooms; Profile > Settings > each settings screen; Bell > Notifications.
REWARD EVENTS (pop up over any screen): Level up, Streak milestone, Goal celebration, Streak freeze, Quest chest.
LIMITS: free limit reached > Paywall > Premium.
Colour the nodes by area (onboarding, learn, practice, tutor, community, profile, settings, rewards) and mark the five tab-bar roots.
```

---

## PART 15: SCREENS AND DETAILS THE EARLIER PARTS DID NOT SPELL OUT (paste after Part 14)

```text
Using the BoshPlus system, design these remaining screens and states, one frame each:
ONBOARDING EXTRAS
- "Journey" intro screen before the path steps: label "LET'S BUILD IT" (new student) or "PICK UP WHERE YOU LEFT OFF" (returning), Ollie, one primary button.
- "Which level are you on?" screen (Beginner / Intermediate / Advanced cards) used to set the starting difficulty.
- Exam date screen with the "No problem!" state when the student has no exam date yet (friendly Ollie, "Set it later" button).
- Log-in error states (wrong password, no internet), sign-up validation errors, "Sign in on a new phone: your progress comes back" restore message.
- Notification permission prompt (Ollie asks to remind you to study) and the "alerts are blocked, open phone settings" hint.
LEARNING EXTRAS
- Lesson "feedback" screen after a lesson (how did it go? thumbs, "Start next lesson", "Continue").
- Lesson search results (Learn tab search): lessons and topics with subject chips.
- Practice-with-papers shortcut from Learn when a course has no lessons yet.
- Revision session summary: cards done, retention %, next review date, streak.
- Daily Trial (Study Lab): timed round screens (question, timer bar, lives), "Round complete" with score, XP, "Play another round".
- Lab: rank ladder (Rookie, Learner, Scholar, Knight, Champion, Master, Legend) with the current rank highlighted and what unlocks next.
- Quest chest and badge-unlock toasts.
STUDY TOOLS EXTRAS
- Element detail sheet, Formula detail screen (formula, variables table, worked example), unit-converter categories list.
- Code Playground: code arrange (drag lines into order) play screen, code predict (what does this print?) screen, challenge detail with test cases, "New challenge: Ollie writes one for you" form (Language, Level, Topic) and the result screen with pass/fail per test and "+10 XP".
- Study Room set-up: Subject, Focus length, Break length, Rounds, "Study alone" and "Start a room"; live room with a room code (for example K7M 3QP) to share, member list, shared focus and break phases, "Leave".
PAPERS EXTRAS
- Past papers filter sheet; paper result with per-question review and "Try this paper again" / "Back to practice papers"; HND past papers with search ("normalisation, BCD, Laplace"), year chips, "National exams, Cameroon" header, and the HND question detail with answer reveal.
COMMUNITY EXTRAS
- Discussion thread with answer composer, upvote, "choose as answer" (asker only), report sheet with reasons; forum empty and offline states; safety notice (no personal details).
SYSTEM SCREENS AND STATES
- Privacy Policy and Terms (numbered section cards, "Last updated").
- Offline banner and retry cards on every network screen; loading skeletons; error toasts.
- Cloud backup states (backed up just now, never backed up, backup failed) and restore on login.
- Streak freeze: where freezes are earned and held (small snowflake counter near the streak), and the "freeze used" card.
- Weekly report card (Monday): minutes studied, XP, best day, streak, one suggestion, "See details".
- Phone widget (home screen): small Ollie widget showing streak and next lesson, in light and dark.
- Phone push notifications: study reminder, streak alert, "someone answered your question", "your answer was chosen".
- Dark-mode version and French-language version of Home, Quiz and Settings.
```

---

## PART 16: FUNCTION CHECKLIST (paste with Part 14 so Stitch shows every function somewhere)

```text
Make sure the screens and the flow together show these functions (add a small callout label where the function appears):
Accounts and data: sign up, log in, log out, delete account, cloud backup and restore, works offline, English and French, light and dark.
Onboarding: choose path (GCE O/L, GCE A/L, HND, BTS), year/level, specialty or subjects, exam date, status, avatar; change path later.
Learning: units and lessons, lesson reader with quick checks, lesson quiz, unit tests, stars, XP, locked/current/done states, revision flashcards with spaced repetition, mistakes notebook.
Practice: daily practice, AI topic practice with questions checked twice, custom topic, past papers (timed and practice mode), HND and BTS question bank, paper results and review.
AI: Professor Ollie tutor chat, explain-a-mistake, photo scanner, voice read-aloud, voice input, consent screen, delete AI data.
Motivation: XP, levels and ranks, streak, streak freeze, daily quests, daily Today card, weekly study goal, study-time heat map, goal celebrations, streak milestone celebrations, badges, Study Lab trials and chests.
Planning: exam countdown, study plan by phase, study reminders, streak alerts.
Community: forum with questions and answers, chosen answer, reports and moderation, weekly league, study rooms with shared timers, notifications inbox, push alerts.
Tools: calculator, periodic table, unit converter, formulas, graph plotter, chemistry toolkit, code playground and challenges.
Money: Premium page, paywall, free-limit messages.
Settings: account and backup, alerts, study and tutor, voice and sounds, language, AI and privacy, about, legal, contact us, owner moderation.
```

---

### Tips for Stitch
- Generate one PART at a time; attach the owl image to PART 1 and say "use the same owl in every screen".
- If Stitch merges screens, add "one frame per numbered screen, same device size".
- Ask for a variant pass: "same screens in dark mode", then "French text version" for the key screens.
