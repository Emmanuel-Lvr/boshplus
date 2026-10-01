# BoshPlus onboarding — Google Stitch prompt (v2)

**How to use:** open the existing BoshPlus Stitch project (so the "Tactile Gamified Study" design system applies). Attach the Professor Ollie mascot PNGs if Stitch allows image uploads. Paste PART 0 first, then ONE batch (A–D) at a time, and approve each before the next. Part 0 must be re-pasted at the start of each batch.

---

# PART 0 — MASTER BRIEF (paste first, every time)

## Role and goal
You are a senior product designer. Design the **onboarding and personalization flow** of **BoshPlus** ("Learn. Play. Level Up."), a gamified exam-prep app for students in Cameroon and West & Central Africa (GCE O/A Level, HND, university). Output high-fidelity **mobile screens, 390×844**, one frame per screen, named `Onboarding — 01 Welcome`, `Onboarding — 02 Learning Path`, and so on.

The flow must feel like **"create your character → choose your quest → discover your abilities → get your personal path"**, never like a registration form. The guide is **Professor Ollie**, the blue academic owl.

## Use the existing design system exactly — do not invent new tokens
- **Font:** Nunito Sans. Headings weight 800–900, body 500–600. No text below 13px. XP, levels, percentages and countdowns are large, bold, tabular numbers.
- **Colors:** canvas #FFFFFF and #F5F6FB, ink #14142B, muted ink #55586E, border #E4E7F2. Primary blue #3D5AFE (darker edge #2741D9). Reward yellow #FFC93C (edge #DDA312) is **only** for XP, rewards, badges and confetti. Streak orange #FF8F1F. AI/level purple #7C4DFF. Success green #22C55E. Error rose #FF4D6D.
- **Subject colors are fixed everywhere:** Mathematics #3D5AFE, Physics #7C4DFF, Chemistry #FF5C9E, English #FF8F1F, Computer Science #19C6E6, Biology #8BD93A, Economics #12B5A0. For the extra subjects use quieter tones: Geography #3F8F6B, History #A0724A, French #D4577A, Literature #8E5BA8.
- **Shape and depth (tactile, not floaty):** buttons and answer cards radius 16; cards radius 24; pills fully round. Every tappable control has a solid 4px darker bottom edge that sinks on press. Cards are flat white with a 2px #E4E7F2 outline and a 3px bottom lip. Only floating sheets get a soft shadow.
- **Icons:** Material Symbols Outlined, 24px, rounded. Never use emoji as UI icons (they render differently on iOS and Android). Emoji may appear inside copy only.
- **Color discipline:** white backgrounds; color is concentrated in selections, progress, rewards and subject identity. One gradient per screen at most. Never rainbow a whole screen.

## Mascot
Use the attached Professor Ollie art. **Do not redraw or restyle him.** Poses available: neutral/main, teaching (tutor), celebrating (arms up, confetti), crowned (premium), and the "Level Up" badge. Use only these. For "thinking" or "working" moments, use the neutral pose with small icon accents (a spinner, a lightbulb), not new artwork. Use Ollie sparingly: at most one per screen, and not on dense selection screens.

## Layout rules
- Respect safe areas. Side gutters 16–24px. Touch targets at least 48×48.
- **Sticky bottom action bar** on every step with one 52px primary tactile button. Keep it clear of the home indicator.
- **Header on every screen after Welcome:** Back button (left), the label `BUILD YOUR JOURNEY` with a **percent-based progress bar** (steps differ per path, so do not use a fixed number of dots), and an optional `Skip` (right). No bottom tab bar during onboarding.
- Light theme only. It must also work at 360×800 (small Android).
- **No device frames, no fake status bar, no browser chrome.** Just the screen.

## Tone
Encouraging and low-pressure. Never shame, never make a wrong answer feel like failure ("Not quite, you've got this"). Say "you can change this later" wherever a choice feels permanent. Teenagers to young adults: playful but not childish.

## Gamification (keep numbers consistent across screens)
Each completed setup screen floats a small `+10 XP` (once per screen, with a bounce). The header shows a small running XP chip. Setup totals **+60 XP**, the diagnostic adds **+100 XP**, so the student ends at **160 XP and reaches Level 2**. Unlocking the learning path awards a badge, **"Journey Starter"**. Confetti is brief (under 2 seconds) and never blocks the button.

## One sample persona (use it on every screen)
Name **Emmanuel**. Path: **GCE A Level, preparing**, exam **June 2027 (about 240 days away)**. Subjects: **Mathematics, Physics, Computer Science**. Target grades A, B, A. Wants help with exam preparation, past questions and staying consistent. Learns by practice questions, flashcards and AI. Studies **1–2 hours per day, evenings** (daily goal 1 hour). Diagnostic: 15 questions, 68% overall (Mathematics 72%, Physics 58%, Computer Science 84%). Strongest: Computer Science. Practice more: Physics. Show **one selected example per selection screen**.

## Avoid
Dense forms, corporate dashboards, tiny text, heavy borders, old-school classroom imagery, clutter, copying any existing company's interface, lorem ipsum.

---

# FLOW MAP (branching)

01 Welcome → 02 Learning Path →
- **GCE** → 03 Level → **O Level** → 05 Exam Target
- **GCE** → 03 Level → **A Level** → 04 Status → Preparing or Retaking → 05 Exam Target; Completed or Just starting → skip to 06
- **HND, University, Secondary** → 03b Your Year → 06
- **Other** → 06

Then: 06 Subjects → 07 Target Grades (skippable) → 08 Help Needed → 09 Learning Style → 10 Study Time → 11 Building → 12 Journey Ready → 13 Diagnostic Intro → 14 Diagnostic Question → 15 Results → 16 Learning Path → 17 Welcome Home.

---

# BATCH A — Welcome and path (01–05, plus 03b)

**01 Welcome.** Large Professor Ollie centered (neutral or waving pose). A few small floating stars, books, XP bolts and a trophy around him, subtle. Headline `Let's build your learning journey.` Subtitle `Tell us a little about yourself and we'll personalize BoshPlus for you.` A pill `About 60 seconds`. Primary button `LET'S BUILD IT →`. Small line `Your answers shape your lessons, challenges and study plan.` Tagline `Learn. Play. Level Up.` near the logo. No progress header on this screen.

**02 Learning Path.** Headline `What's your learning path?` Subtitle `Choose the one that fits you best.` Five large selectable cards, each with a Material Symbols icon tile, title and one-line description: **GCE** (General Certificate of Education), **HND** (Higher National Diploma), **University** (University and higher education), **Secondary school** (School and secondary education), **Other** (Something else). Selected state: slightly scaled up, checkmark, stronger primary border, subtle glow, `+10 XP` floating up. Button `CONTINUE →`.

**03 GCE Level.** Headline `Which level are you on?` Two big cards: **GCE O Level** ("Ordinary Level · Build your foundation") and **GCE A Level** ("Advanced Level · Take your knowledge further"). Show A Level selected.

**03b Your Year** (HND, University, Secondary). One compact screen: `Which year are you in?` with large chips (HND 1, HND 2; University Year 1 to 4+; Secondary Form 1 to 5, Lower Sixth, Upper Sixth). Show University selected.

**04 A Level Status.** Headline `Where are you right now?` Four cards: **Preparing** (I'm studying for my A Level exams), **Retaking** (I'm repeating one or more subjects), **Completed** (I've already finished my A Level), **Just starting** (I'm beginning my A Level journey). Subtle accent per card, same design system. Show Preparing selected.

**05 Exam Target** (only for Preparing or Retaking). Headline `When's the big day?` Subtitle `Set a target so BoshPlus can keep you on track.` Three choices: **This year**, **Next year**, **Not sure yet**. When a date is chosen, show a month-and-year picker and then an **exam countdown card**: `GCE A LEVEL`, `JUNE 2027`, a big `240` with `DAYS TO GO` and a circular or horizontal progress meter. Show the countdown state.

---

# BATCH B — Personalization (06–10)

**06 Subjects.** Headline `What are you studying?` Subtitle `Pick your subjects. You can change these any time.` A 2-column grid of subject cards with Material Symbols icons and the fixed subject colors: Mathematics, Physics, Chemistry, Biology, Computer Science, Economics, Geography, History, English, French, Literature. Selected card: filled subject color, checkmark, small scale bounce. Sticky bar: `3 subjects selected` and `CONTINUE →`. Show Mathematics, Physics and Computer Science selected.

**07 Target Grades.** Headline `What are you aiming for?` Subtitle `This helps us tune your practice.` One row per chosen subject, each with a row of grade chips **A B C D E** (not a dropdown, which is awkward on phones). Show A, B, A selected. A clear ghost button `I'll set targets later`. No pressure copy.

**08 Help Needed.** Headline `What do you want help with most?` Subtitle `Choose everything that sounds like you.` Multi-select cards: Understanding difficult topics, Exam preparation, Improving my grades, Staying consistent, Building a study habit, Practicing past questions. Selected cards visibly transform (filled, check, bounce). Show three selected.

**09 Learning Style.** Headline `How do you like to learn?` Subtitle `Pick the formats that work best for you.` A playful 2-column grid of multi-select tiles: Read explanations, Watch videos, Practice questions, Flashcards, Learn with AI, Challenges and games. Show three selected.

**10 Study Time.** Two parts on one screen. Part 1, `How much time can you realistically study?` with four cards: 15–30 min/day, 30–60 min/day, 1–2 hours/day, 2+ hours/day. Subtitle `Don't worry, we'll build around your schedule.` Part 2, `When do you usually study?` with four chips: Morning, Afternoon, Evening, It varies. Show 1–2 hours and Evening selected.

---

# BATCH C — Building and diagnostic (11–14)

**11 Building.** Ollie (neutral pose) with a concentrating look via small icon accents. Headline `Building your BoshPlus journey...` An animated checklist with ticks appearing one by one: Setting up your subjects, Preparing your learning path, Creating your first challenges, Setting your daily goal, Personalizing recommendations. A colorful progress bar ending at `100%`. Subtle floating XP and stars.

**12 Journey Ready.** Ollie celebrating, brief confetti. Headline `Your journey is ready!` A summary card: GCE A Level, 3 subjects, Exam preparation, Daily goal 1 hour, exam June 2027. Then a card `YOUR FIRST MISSION: Complete your first diagnostic challenge` with reward `+100 XP`. Button `START MY JOURNEY →`.

**13 Diagnostic Intro.** Ollie in teaching pose. Headline `Let's discover your strengths.` Subtitle `This short challenge helps BoshPlus understand what you already know.` Facts: 15 questions, about 5–10 minutes, reward +100 XP. A reassuring note: `Your results won't define your ability. They just help us choose the right starting point.` Button `START CHALLENGE →`.

**14 Diagnostic Question.** Use the existing quiz look. Header `QUESTION 4 / 15`, progress bar, `+20 XP` chip. Question `What is the derivative of x²?` Four large answer cards: A. x, B. 2x, C. x², D. 2. Design **three frames**: default with one option selected; **correct** (green, `+20 XP`, short explanation); **incorrect** (rose tile, warm copy `Not quite, you've got this`, correct answer shown, explanation). Wrong answers must feel gentle.

---

# BATCH D — Results, path, handoff, and system (15–17)

**15 Results.** Ollie in the proud/supportive (teaching) pose. Headline `Here's your starting point!` A large `68%` score ring. `You're already strong in several areas.` Per-subject bars: Mathematics 72%, Physics 58%, Computer Science 84%, each in its subject color. Badges: `Strongest area: Computer Science`, `Practice more: Physics`. Button `BUILD MY LEARNING PATH →`.

**16 Learning Path.** Headline `Your learning path is ready.` A game-style vertical path for **Physics** (the area to practice most): completed nodes with ticks, the current node glowing with Ollie beside it, then locked nodes, each with an XP reward label. Show a `Journey Starter` badge unlocking. Button `START FIRST LESSON →`. A small subject switcher at the top for the other two subjects.

**17 Welcome Home.** Headline `Welcome to BoshPlus, Emmanuel!` Three reward rows: a streak line `Your first streak starts today`, `+160 XP earned · Level 2 reached`, `Your first mission is waiting`. Button `ENTER BOSHPLUS →`.

**Design system board (one frame).** Show the reusable pieces with Default, Selected, Pressed, Disabled, Completed and Locked states where they apply: header with progress, selection card, subject card, grade chip, study-time card, exam countdown card, XP badge, reward badge, primary and secondary buttons, quiz answer card, progress bar, result card, learning-path node, celebration overlay.
