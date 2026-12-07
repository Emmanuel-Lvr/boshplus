# BoshPlus — TikTok Carousel Prompt Pack (v2)

A ready-to-use pack for making a 7-slide TikTok photo carousel that introduces BoshPlus before launch.

| | |
|---|---|
| **Platform** | TikTok photo carousel (Photo Mode) |
| **Slides** | 7 |
| **Canvas** | 1080 × 1920 px, 9:16 portrait |
| **Style** | Glossy 3D cartoon, mobile-game world, blue and gold |
| **Languages** | English on the slides, with French copy ready for a second post |
| **Goal** | Get students to stop scrolling, swipe to the end, comment, and follow |

---

## What changed from v1

1. **Built for TikTok.** The first slide is now a scroll-stopping hook, not a logo. Each slide is laid out for TikTok's screen, so the buttons, caption and username don't cover the text.
2. **Story order.** The slides now tell a story: *the problem → meet BoshPlus → pick your level → meet Ollie → try a question → see the toolkit → follow.* The old order opened with the brand, which is weaker on TikTok.
3. **The text is part of the image.** Every prompt gives the image generator the exact words in quotes, where each line goes, and how it should look (font style, size, colour). The words are kept short, so the generator is more likely to spell them right. If a word still comes out wrong, there's a fix-up prompt, and each slide has a layout guide for fixing it by hand in CapCut or Canva.
4. **Short prompts that work on their own.** Image generators don't follow long "act as a creative director" speeches well, and many don't remember earlier messages. Each slide prompt now starts with the same short **Style Block**, so every prompt works by itself.
5. **Only real features.** Each feature on the slides was checked against the app: Professor Ollie the AI tutor, the question scanner, lessons and daily practice, past papers, revision flashcards, mock exams, study tools, XP, streaks and the weekly league. No prices, numbers, ratings, launch dates or "available now".
6. **A better quiz question.** "15 × 4" was too easy to start a debate in the comments. The new question is quick, GCE-style, and catches people who rush.
7. **French copy** for every slide. Cameroon is bilingual, and a French version doubles your reach.
8. **Fixed typos.** The v1 headings had invisible characters inside "BOSHPLUS". The brand is always written **BoshPlus** (one word, capital B and P — not "Bosch Plus").

---

## Before you start (5 minutes)

### 1. Pick your Ollie reference picture
Upload **one clean, front-facing picture of Professor Ollie** with every prompt. Good choices from the app:
- `assets/images/mascot/mascot.webp` (standard pose)
- `assets/images/mascot/mascot-wave.webp` (waving)

Use the **same picture for all 7 slides.** If your tool lets you upload two, add `mascot-wave.webp` as a second reference.

### 2. Use one image tool for the whole set
Switching tools halfway changes the look. Choose a tool that accepts a reference picture, can make 9:16 images, and **is good at writing text in images**. Some tools spell words well, others don't. Do a quick test first: ask for a blue poster that says "BoshPlus". If it can't spell that cleanly, use a different tool.

### How text in the prompts works
- Every word that should appear on the slide is written **in quotes** in the prompt. The generator should copy it letter for letter.
- **No emojis in the image text.** Image generators draw emojis badly. Where the slide needs one, the prompt asks for a small 3D icon instead (for example, a Cameroon flag or an owl). Keep emojis for the TikTok caption.
- **For the French version**, swap the quoted English words in the prompt for the French words from the slide's table. Everything else in the prompt stays the same.

### 3. Get your fonts ready
- **All text:** **Nunito Sans** (Black and ExtraBold). It's the app's own font, so the posts and the app will match. It's free on Google Fonts and available in Canva.
- If your editor doesn't have Nunito Sans, use **Nunito** or **Baloo 2 ExtraBold**.

### 4. Brand colours

| Name | Hex | Use |
|---|---|---|
| Royal blue | `#0737A5` | Main backgrounds |
| Deep navy | `#031747` | Text outlines, shadows, darkest areas |
| Electric blue | `#086BFF` | Buttons, glows, gradients |
| Cyan | `#00BFFF` | Rim light, sparkles, light trails |
| White | `#FFFFFF` | Main text |
| Golden yellow | `#FFC629` | Key words, coins, stars, the main button |

---

## TikTok safe zones (where text can go)

TikTok covers parts of the picture with its own buttons and text. On a 1080 × 1920 slide, **keep all words and Ollie's face inside the safe box**:

```
┌──────────────────────────────┐  y = 0
│  TOP: "Following | For You"  │  avoid ~0–200 px
├──────────────────────────┬───┤  y ≈ 200
│                          │ R │
│        SAFE BOX          │ I │  right rail: likes, comments,
│   x ≈ 60 → 900           │ G │  shares — avoid ~x 920–1080
│   y ≈ 200 → 1450         │ H │
│                          │ T │
├──────────────────────────┴───┤  y ≈ 1450
│ BOTTOM: username, caption,   │  avoid ~1450–1920
│ music, slide dots            │  (art only, no words)
└──────────────────────────────┘  y = 1920
```

These sizes are approximate and change a little between phones and app versions. **Before you post, preview the draft in TikTok** and check that nothing important is covered.

The art should still fill the **whole** 1080 × 1920 canvas. Only the **words** need to stay inside the safe box.

---

## The Style Block (paste at the top of EVERY slide prompt)

```
STYLE BLOCK — BoshPlus campaign
Premium 3D cartoon render, like a frame from a high-end animated film mixed with a polished mobile game. Glossy materials, soft global illumination, rim lighting, shallow depth of field, rich but controlled colour.
Palette: royal blue #0737A5, deep navy #031747, electric blue #086BFF, cyan #00BFFF light accents, white, and golden yellow #FFC629 highlights. Blue and gold must dominate; other colours only as small accents.
Character: Professor Ollie, exactly as in the attached reference image — a round owl with royal-blue and bright-blue feathers, white face and chest, large amber-orange eyes, yellow beak and feet, navy graduation cap with a golden tassel, glossy 3D cartoon finish. Keep his face, colours, proportions and cap identical to the reference. Only his pose and expression change.
Vertical 9:16 portrait, 1080x1920. One clear focal point. Clean, uncluttered composition with strong depth.
TEXT RULES: Write ONLY the exact words given in quotes in this prompt, spelled exactly as written, with the same capital letters. The brand name is always "BoshPlus" — one word, B-o-s-h-P-l-u-s. Typography: bold, rounded, modern sans-serif (like Nunito Sans Black), crisp and perfectly legible on a phone, with a thick deep-navy #031747 outline and a soft drop shadow so it pops like a game title. White is the main text colour; golden yellow #FFC629 for the highlighted words. No other writing, letters or numbers anywhere — books, screens, papers and signs stay blank. Keep all text inside the central safe area: not in the top 10%, not in the right 15%, not in the bottom 25% of the image.
```

**Tip:** if a generator adds extra random letters, add this to the end of the prompt: *"Apart from the quoted words, no writing of any kind. Signs, books, screens and papers must be blank."*

---

## Slide map

| # | Slide | Job | What the viewer should feel |
|---|---|---|---|
| 01 | The hook | Stop the scroll | "That's me 😭" |
| 02 | BoshPlus reveal | Brand introduction | "Ooh, what is this?" |
| 03 | Pick your level | "This is for me" | "I'm O/L / A/L / HND / BTS" |
| 04 | Meet Ollie | Mascot and AI tutor | "I want to try this" |
| 05 | The challenge | Comments | "I know the answer!" |
| 06 | Power-ups | Show the features | "It has everything" |
| 07 | Coming soon | Follows | "I'm following so I don't miss it" |

---

# SLIDE 01 — THE HOOK

**Job:** stop the thumb in the first second. It must work as a still image with **no** BoshPlus logo yet. On TikTok, people decide in about a second whether to swipe on.

### On-screen text

| | English | Français |
|---|---|---|
| **Headline** (huge, 2–3 lines) | POV: Your **GCE** is coming… and you haven't started revising 😭 | POV : Ton **GCE** approche… et tu n'as pas encore commencé à réviser 😭 |
| **Swipe cue** (small pill, bottom of safe box) | Swipe → we got you | Swipe → on s'en occupe |

**Other hooks to try** (test one per post and keep the winner):
- "STOP SCROLLING if you're writing GCE, HND or BTS 👀" / "ARRÊTE DE SCROLLER si tu passes le GCE, le HND ou le BTS 👀"
- "POV: It's 2 a.m. and your paper is tomorrow 😭" / "POV : Il est 2 h du matin et ton examen, c'est demain 😭"
- "Your study partner just got an upgrade 🦉" / "Ton partenaire de révision vient de passer au niveau supérieur 🦉"

### Image prompt

```
[paste STYLE BLOCK]

Scene: a funny, dramatic late-night study moment. A student's desk at night in a cosy bedroom, lit by a desk lamp and the cool blue glow of a phone. A huge, wobbling tower of textbooks and loose exam papers is about to topple, with a few blank pages flying through the air in slow motion. A wall clock in the background shows a late hour (simple hands, no numerals).

Professor Ollie peeks over the top of the book tower, eyes wide, one wing raised to his cheek, in an exaggerated "oh no!" cartoon expression — comic, not sad. Small cyan sparkles around him hint that help has arrived.

Composition: Ollie and the book tower fill the lower-middle and centre of the frame. The upper part of the image is a calm, dark-blue, softly blurred wall with gentle bokeh, so the headline stands out clearly. Strong contrast between the warm lamp light and the deep blue room.

TEXT ON THE IMAGE:
1. Large headline in the upper part of the image, centred, on three lines, very big and bold:
   "POV: Your GCE is coming…"
   "and you haven't started"
   "revising"
   White letters with a thick navy outline; the word "GCE" in golden yellow. Next to the last word, a small 3D crying-laughing face icon (not an emoji, a 3D cartoon icon).
2. Just above the bottom quarter, centred, a small rounded electric-blue pill-shaped button with white text: "Swipe → we got you"

Mood: relatable, funny, cinematic. Avoid: anything messy or grim, real brand logos, any other writing on books or papers.
```

### Layout guide (sizes and colours, also for fixing text by hand)
- Headline: **Nunito Sans Black**, about 96–110 px, white, centred in the top area (y ≈ 260–700). "GCE" in **gold #FFC629**. Add a navy `#031747` outline (8–10 px) and a soft drop shadow so it reads on any phone.
- Swipe pill: rounded rectangle in electric blue `#086BFF`, white text 44 px, placed at y ≈ 1330, centred.

---

# SLIDE 02 — MEET BOSHPLUS

**Job:** the big brand reveal. It should feel like the title screen of a game.

### On-screen text

| | English | Français |
|---|---|---|
| **Logo word** | **Bosh**Plus (Bosh = white, Plus = gold) | **Bosh**Plus |
| **Line 1** | Your study adventure starts here | Ton aventure d'études commence ici |
| **Line 2** (small badge) | Built for Cameroonian students 🇨🇲 | Conçu pour les élèves camerounais 🇨🇲 |

### Image prompt

```
[paste STYLE BLOCK]

Scene: the opening title screen of a magical educational adventure game. A vast deep-blue twilight sky fading to electric blue at the horizon. Floating islands drift in the distance — one with a tiny glowing library, one with a stack of giant books, one with a small observatory. Glowing golden coins and stars float through the air. A winding glowing blue path leads from the foreground towards the islands. Soft clouds, gentle cyan light trails curving through the sky.

Professor Ollie stands proudly on a small rocky ledge in the lower-middle of the frame, waving one wing at the viewer with a big warm smile, cap tassel swinging. An open book floats beside him, glowing softly with blank pages.

Composition: the upper-middle of the frame is open sky with a subtle radial glow, where the logo sits. Ollie is the second focal point below it.

TEXT ON THE IMAGE:
1. The brand name as a huge, glossy 3D game-title logo in the upper-middle, centred: "BoshPlus" — one word. The part "Bosh" in glossy white, the part "Plus" in glossy golden yellow, both with a thick deep-blue outline, cyan rim light, and a chunky 3D depth like a video-game title.
2. Directly under the logo, in clean white bold letters, smaller: "Your study adventure starts here"
3. Above Ollie's head, a small white rounded badge with navy text: "Built for Cameroonian students", with a tiny Cameroon flag icon (green, red and yellow vertical stripes with a yellow star in the middle) at the end.

Mood: wonder, adventure, "press start". Avoid: clutter, any other writing, real-world logos.
```

### Layout guide (sizes and colours, also for fixing text by hand)
- **BoshPlus** wordmark: Nunito Sans Black, 170–200 px, centred around y ≈ 520. "Bosh" white, "Plus" gold `#FFC629`, both with a 12 px navy outline, a cyan outer glow, and a 0 / 12 px navy drop shadow for a chunky 3D look.
- Line 1: white, 58 px, just below the logo.
- Line 2: a small white pill with navy text (40 px), placed above Ollie's head.

> **Use the real logo if you have one.** If BoshPlus has an official logo file, place that instead of typing the word.

---

# SLIDE 03 — PICK YOUR LEVEL

**Job:** every viewer should find themselves on this slide. Make it look like a character-select screen.

### On-screen text

| | English | Français |
|---|---|---|
| **Headline** | CHOOSE YOUR PATH | CHOISIS TON PARCOURS |
| **Card 1** | GCE O/L | GCE O/L |
| **Card 2** | GCE A/L | GCE A/L |
| **Card 3** | HND | HND |
| **Card 4** | BTS | BTS |
| **Ollie's bubble** | Which one are you? Comment 👇 | Tu es lequel ? Dis-le en commentaire 👇 |

### Image prompt

```
[paste STYLE BLOCK]

Scene: a level-selection menu from a premium mobile game, floating in a deep-blue space with soft cyan light rays and drifting golden sparkles.

Four large, chunky, glossy 3D selection cards arranged in a neat 2 x 2 grid in the centre of the frame, each with thick rounded edges, a soft inner glow and a gentle drop shadow. The TOP HALF of each card is a flat, slightly lighter panel holding the card's label. The bottom half of each card shows one small 3D icon:
- top-left card, royal-blue tint: a graduation cap resting on two books
- top-right card, purple-blue tint: an open textbook with a golden star above it
- bottom-left card, golden-orange tint: a rolled certificate with a ribbon and a briefcase
- bottom-right card, teal-green tint: a diploma scroll beside a laptop
Small blank star slots and simple progress dots under each card, like an unlock screen.

Professor Ollie stands at the lower right, beside the grid, pointing at the cards with an excited, encouraging face. Next to his head, a white rounded speech bubble.

Composition: an open area across the top for the headline. The grid sits in the middle; Ollie overlaps slightly in front of the bottom-right corner for depth. Keep everything inside the central area of the frame, clear of the right edge.

TEXT ON THE IMAGE:
1. Headline across the top, centred, very big and bold: "CHOOSE YOUR PATH" — white with a navy outline, the word "PATH" in golden yellow.
2. One big, bold, navy label in the top panel of each card, large enough to read at a glance:
   - top-left card: "GCE O/L"
   - top-right card: "GCE A/L"
   - bottom-left card: "HND"
   - bottom-right card: "BTS"
3. Inside Ollie's speech bubble, in navy: "Which one are you?"

Avoid: any other text or numbers, clutter, flat clipart.
```

### Layout guide (sizes and colours, also for fixing text by hand)
- Headline: white, 96 px, "PATH" / "PARCOURS" in gold, at y ≈ 260–360.
- Card labels: navy `#031747` text, Nunito Sans Black, 80–90 px, centred in each top panel. They must be readable at a glance.
- Speech bubble: navy text, 42 px.

---

# SLIDE 04 — MEET PROFESSOR OLLIE

**Job:** make Ollie lovable, and show the two features people get straight away: ask him anything, and snap a photo of a question.

### On-screen text

| | English | Français |
|---|---|---|
| **Headline** | MEET PROFESSOR OLLIE 🦉 | VOICI LE PROFESSEUR OLLIE 🦉 |
| **Sub-headline** | Your AI study buddy | Ton compagnon d'études IA |
| **Point 1** | 💬 Stuck on a topic? Ask Ollie. | 💬 Bloqué sur un chapitre ? Demande à Ollie. |
| **Point 2** | 📸 Snap a question. Ollie helps you understand it. | 📸 Prends une question en photo. Ollie t'aide à la comprendre. |
| **Ollie's bubble** | Hey! Ready to learn something new? | Salut ! Prêt à apprendre un truc nouveau ? |

### Image prompt

```
[paste STYLE BLOCK]

Scene: a magical floating digital library at night. Tall curved bookshelves glowing with soft blue light fade into the background. Floating books drift slowly, small glowing blue knowledge orbs hover in the air, and a few floating cards with simple geometric shapes (a triangle, a circle, a small bar chart — no writing) orbit gently.

Professor Ollie is the hero, large and centred in the lower half of the frame, filling about 45% of the image height. He holds a glowing smartphone in one wing, the screen facing the viewer and showing only a soft blue gradient with a camera-viewfinder corner frame (blank — no text). His other wing gestures warmly towards the viewer. He smiles confidently and looks straight into the camera, cap tilted slightly, tassel catching golden light. Next to his head, a white rounded speech bubble.

Composition: the upper part of the image is softly blurred shelves and gentle glow, so the headline and two short lines read clearly. Warm golden key light on Ollie, cool cyan rim light behind him.

TEXT ON THE IMAGE:
1. Headline at the top, centred, very big and bold: "MEET PROFESSOR OLLIE" — white with a navy outline, the word "OLLIE" in golden yellow.
2. Directly below, smaller, in bright cyan: "Your AI study buddy"
3. Below that, two short lines, each on its own dark-navy rounded pill, white text, with a small 3D icon at the start:
   - speech-bubble icon, then: "Stuck on a topic? Ask Ollie."
   - camera icon, then: "Snap a question. Ollie helps you understand it."
4. Inside Ollie's speech bubble, in navy: "Hey! Ready to learn something new?"

Mood: warm, friendly, funny, full of personality. Avoid: robots, sci-fi clutter, any other writing on the phone or books.
```

### Layout guide (sizes and colours, also for fixing text by hand)
- Headline: white 92 px, "OLLIE" in gold, y ≈ 240.
- Sub-headline: cyan `#00BFFF`, 56 px.
- The two points: white, 46 px, each on a dark-navy pill with 60% opacity, stacked at y ≈ 470–640.
- Speech bubble: navy, 40 px.

> **Keep it honest:** don't add "unlimited", "24/7", "free" or "instant answers" here. Those aren't confirmed for launch.

---

# SLIDE 05 — THE CHALLENGE

**Job:** get comments. A question people can answer in 5 seconds, with one tempting wrong answer, starts debates in the comments.

### On-screen text

| | English | Français |
|---|---|---|
| **Top tag** | LEVEL 01 · QUICK MATHS | NIVEAU 01 · CALCUL RAPIDE |
| **Headline** | THINK YOU'RE READY? 🧠 | TU TE CROIS PRÊT ? 🧠 |
| **Question** | If 3x + 5 = 20, what is x? | Si 3x + 5 = 20, combien vaut x ? |
| **Answers** | A. 3  B. 5  C. 8  D. 15 | A. 3  B. 5  C. 8  D. 15 |
| **CTA** | Drop your answer in the comments 👇 | Mets ta réponse en commentaire 👇 |
| **Ollie's bubble** | No cheating! 👀 | Pas de triche ! 👀 |

Don't add lines like "only 1 in 3 get this right". It sounds catchy, but it's a made-up number.

**Answer: B (x = 5).** Don't show it on the slide. Pin a comment a few hours after posting, or reply to the best comment with a short video of Ollie explaining it. That gives you your next post for free.

**Why this question:** it looks like a real GCE O/L warm-up, takes seconds, and has tempting traps. **D (15)** catches people who stop at 3x = 15 and forget to divide by 3. **C (8)** catches people who add 5 instead of subtracting it (25 ÷ 3 ≈ 8). Wrong answers in the comments make people reply and correct each other, which helps the post spread.

### Image prompt

```
[paste STYLE BLOCK]

Scene: a level screen from a bright mobile quiz game, floating in an electric-blue space with soft cyan light streaks and a few drifting golden coins.

A large, chunky floating quiz panel fills the centre of the frame: bright white surface, thick glossy electric-blue border, big rounded corners, playful 3D depth and a soft shadow underneath. On the panel: a wide strip at the top holding the question, and below it four large rounded answer buttons stacked vertically, each a different soft tint (light blue, light gold, light cyan, light purple), evenly spaced.

Above the panel: a game HUD bar with three small glossy red hearts on the left, a golden XP progress bar in the middle (about one third filled), and a golden star on the right. A small round stopwatch icon floats near the panel's top corner (no numbers on it).

Professor Ollie stands at the lower left beside the panel, leaning in with a curious, playful, slightly mischievous expression, one eyebrow raised, pointing at the answer buttons as if challenging the viewer. Next to his head, a white rounded speech bubble.

Composition: the small tag and headline sit at the top. The quiz panel is the main focal point. Keep the panel inside the central area of the frame, clear of the right edge and the bottom fifth.

TEXT ON THE IMAGE:
1. At the top, a small golden pill-shaped tag with navy text: "LEVEL 01 · QUICK MATHS"
2. Under it, a big bold headline: "THINK YOU'RE READY?" — white with a navy outline, the word "READY" in golden yellow.
3. In the question strip on the panel, big navy text: "If 3x + 5 = 20, what is x?"
4. On the four answer buttons, top to bottom, big navy text, each starting with its letter in electric blue:
   "A. 3"
   "B. 5"
   "C. 8"
   "D. 15"
5. Just under the panel, an electric-blue pill with white text: "Drop your answer in the comments"
6. Inside Ollie's speech bubble, in navy: "No cheating!"

Avoid: any other text or numbers, a ticked or highlighted answer (no answer may look correct), clutter.
```

### Layout guide (sizes and colours, also for fixing text by hand)
- Tag: small gold pill with navy text, 36 px, y ≈ 230.
- Headline: white, 84 px, y ≈ 300.
- Question: navy, Nunito Sans Black, 64 px, in the question strip.
- Answers: navy, 58 px, letter in electric blue, left-aligned inside each button.
- CTA: white, 50 px, on an electric-blue pill just under the panel (above y 1450).

---

# SLIDE 06 — YOUR POWER-UPS

**Job:** show how much is inside the app, made to look like collectible power-up cards. Six cards maximum, so each one is readable.

### On-screen text

| | English | Français |
|---|---|---|
| **Headline** | UNLOCK YOUR POWER-UPS ⚡ | DÉBLOQUE TES BONUS ⚡ |
| **Card 1** | Past Papers | Anciennes épreuves |
| **Card 2** | Daily Practice | Entraînement du jour |
| **Card 3** | Revision Cards | Fiches de révision |
| **Card 4** | Mock Exams | Examens blancs |
| **Card 5** | Question Scanner | Scanner de questions |
| **Card 6** | Study Tools | Outils d'étude |
| **Bottom line** | Earn XP · Keep your streak · Climb the weekly league 🏆 | Gagne de l'XP · Garde ta série · Grimpe dans la ligue 🏆 |

All of these are real features in the app today. Don't add features that aren't on this list.

### Image prompt

```
[paste STYLE BLOCK]

Scene: a magical treasure vault in a mobile game — a round blue chamber with glowing cyan runes on the walls (abstract shapes only), golden light spilling from above, a few floating coins and soft sparkles.

Six collectible power-up cards float in a neat 2-column x 3-row grid in the centre of the frame. Each card is a glossy 3D trading card with a thick golden frame, rounded corners, a soft glow around the edge, and a small row of three golden stars at the top. The bottom third of each card is a flat navy banner holding the card's title. The top two-thirds shows one 3D object:
1. a neat stack of exam papers tied with a ribbon
2. a glowing checklist with a big golden tick and a small flame
3. a fan of colourful flashcards with tiny stars
4. a stopwatch resting on a sealed exam envelope
5. a smartphone emitting a cyan scanning beam over a sheet of paper
6. a calculator, a small molecule model and a ruler grouped together

Professor Ollie stands at the bottom centre, half in front of the grid, holding open a glowing golden treasure chest with light pouring out, delighted and proud like he is presenting the treasure.

Composition: the headline sits in a band across the top. Cards evenly spaced with breathing room, kept inside the central area of the frame and clear of the right edge. The bottom fifth is soft glowing floor and Ollie's chest, with no important detail.

TEXT ON THE IMAGE:
1. Headline across the top, centred, very big and bold: "UNLOCK YOUR POWER-UPS" — white with a navy outline, the word "POWER-UPS" in golden yellow, with a small 3D golden lightning-bolt icon at the end.
2. On each card's navy banner, a bold white title, matching the card's object (left to right, top to bottom):
   card 1: "Past Papers"
   card 2: "Daily Practice"
   card 3: "Revision Cards"
   card 4: "Mock Exams"
   card 5: "Question Scanner"
   card 6: "Study Tools"
3. Under the grid, above Ollie, a navy pill with smaller white text: "Earn XP · Keep your streak · Climb the weekly league"

Avoid: any other writing or numbers, overcrowding, more or fewer than six cards.
```

### Layout guide (sizes and colours, also for fixing text by hand)
- Headline: white 88 px, "POWER-UPS" / "BONUS" in gold, y ≈ 230.
- Card titles: white, Nunito Sans ExtraBold, 40–44 px, centred in each navy banner. Two lines are fine.
- Bottom line: white, 40 px, on a navy pill, placed above y 1450.

---

# SLIDE 07 — COMING SOON

**Job:** turn interest into a follow. This is the "final boss" of the carousel: big, bright and celebratory.

### On-screen text

| | English | Français |
|---|---|---|
| **Headline** | **Bosh**Plus IS COMING SOON 🚀 | **Bosh**Plus ARRIVE BIENTÔT 🚀 |
| **Supporting line** | Something big is being built for Cameroonian students. | Quelque chose de grand se prépare pour les élèves camerounais. |
| **Golden button** | FOLLOW SO YOU DON'T MISS LAUNCH DAY | ABONNE-TOI POUR NE PAS RATER LE LANCEMENT |
| **Small line** | Sneak peeks · Study challenges · Launch news | Avant-premières · Défis d'étude · Infos du lancement |
| **Comment prompt** | Comment "READY" if you're in 🙋 | Écris « PRÊT » en commentaire si tu es partant 🙋 |

### Image prompt

```
[paste STYLE BLOCK]

Scene: the epic final scene before a game launches. A giant glowing circular portal of electric blue and cyan energy dominates the upper-middle of the frame, swirling with golden sparks. Floating islands with tiny libraries surround it. A sleek, cartoon rocket painted royal blue and gold stands on a launch pad to one side, steam and golden light pouring from its base, about to lift off. Golden coins, stars and confetti burst through the air. Glowing paths lead into the portal.

Professor Ollie stands in the foreground, lower-centre, excited and confident, one wing raised in a big wave, the other holding a small plain golden flag. His cap tassel flies in the wind from the rocket.

Composition: the centre of the portal is a bright, smooth glow with the headline inside it — no objects there. Below the portal and above Ollie, a clear horizontal space holds a large button. Ollie's head stays above the bottom fifth. Keep important detail clear of the right edge.

TEXT ON THE IMAGE:
1. Inside the portal glow, centred, the biggest text on the slide, as a glossy 3D game-title logo on two lines:
   "BoshPlus" — one word, "Bosh" in glossy white and "Plus" in glossy golden yellow, thick deep-blue outline, cyan glow.
   "IS COMING SOON" — white, bold, slightly smaller, with a small 3D rocket icon at the end.
2. Under the portal, white text: "Something big is being built for Cameroonian students."
3. Below that, a large glossy golden game-style button with a thick navy outline and a darker gold 3D edge underneath, with bold navy text on two lines: "FOLLOW SO YOU DON'T" / "MISS LAUNCH DAY"
4. Under the button, smaller white text: "Sneak peeks · Study challenges · Launch news"

Mood: celebration, anticipation, "something big is coming". Avoid: any other writing, dates, numbers, real logos.
```

### Layout guide (sizes and colours, also for fixing text by hand)
- Headline: Nunito Sans Black, 120–140 px, centred inside the portal glow (y ≈ 420–700). "Bosh" white, "Plus" gold, navy outline and cyan glow, same as slide 02.
- Supporting line: white, 46 px.
- Golden button: rounded rectangle, gold `#FFC629`, navy text 46 px, 6 px navy outline, a darker gold "pressed" edge underneath for a 3D game-button look, y ≈ 980–1100.
- Small line and comment prompt: white, 38 px, stacked above y 1450.

---

# Making the slides consistent

### If Ollie starts to change
Re-upload the reference image and add this to the start of the prompt:

```
IMPORTANT: Professor Ollie must match the attached reference exactly — same face shape, same amber-orange eyes, same royal-blue and bright-blue feathers, same white face and chest, same yellow beak and feet, same navy graduation cap with golden tassel. Do not redesign him, do not add clothing, do not change his proportions. Only his pose and expression may change.
```

### Fix-up prompt for a slide that's almost right

```
Keep this image's concept, layout and camera angle. Improve it so that:
1. Professor Ollie matches the reference image exactly.
2. The palette stays royal blue, electric blue, cyan, white and golden yellow.
3. The text is big, bold, crisp and readable on a phone, with a navy outline.
4. Apart from the slide's own words, there is no extra writing anywhere.
5. Lighting is polished: warm gold key light, cyan rim light, soft shadows.
6. Nothing important is near the right edge or the bottom fifth.
Do not add new objects, characters or features.
```

### If a word comes out misspelled
Image generators sometimes get one or two words wrong. In order, try:

1. **Ask it to fix only the text.** Use the image you got and send:
   ```
   Keep this image exactly the same. Only fix the text. The text must read exactly:
   "[paste the correct words for this slide, line by line]"
   Spell every word exactly as written, letter for letter. The brand name is "BoshPlus" — B-o-s-h-P-l-u-s, one word.
   ```
2. **Regenerate the slide** 2–3 times. One version is often clean.
3. **Shorten the text** in the prompt. Long lines are the ones that usually break.
4. **Fix it by hand.** Cover the wrong word with a shape in CapCut or Canva and type it in **Nunito Sans Black**. Each slide's layout guide gives the sizes and colours.

### Final check before posting (every slide)
- [ ] "BoshPlus" spelled exactly like this, every time.
- [ ] Ollie looks the same on all 7 slides.
- [ ] All text is inside the safe box and readable on a phone held at arm's length.
- [ ] Every word on the slide matches the prompt exactly. Zoom in and read each one, letter by letter.
- [ ] No extra random letters or "fake writing" on books, screens or papers.
- [ ] No prices, dates, user numbers, ratings or "download now".
- [ ] Exported as 1080 × 1920 PNG or high-quality JPG. If your generator made a smaller image, upscale it before adding text, so the text stays sharp.

---

# Posting on TikTok

### Caption (English)

```
POV: GCE is coming and you're not ready 😭 Meet BoshPlus 🦉💙

We're building a study app for Cameroonian students — GCE O/L, A/L, HND and BTS. Past papers, practice, revision cards, mock exams and Professor Ollie, your AI study buddy.

Slide 5: what's x? Answer in the comments 👇
Follow so you don't miss launch day 🚀

#BoshPlus #GCECameroon #CameroonStudents #Cameroon #237 #StudyTok #HND #BTS #Revision
```

### Caption (Français)

```
POV : Le GCE approche et tu n'es pas prêt 😭 Voici BoshPlus 🦉💙

On construit une appli d'études pour les élèves camerounais — GCE O/L, A/L, HND et BTS. Anciennes épreuves, exercices, fiches de révision, examens blancs et le Professeur Ollie, ton compagnon d'études IA.

Slide 5 : combien vaut x ? Réponds en commentaire 👇
Abonne-toi pour ne pas rater le lancement 🚀

#BoshPlus #GCECameroun #ÉlèvesCamerounais #Cameroun #237 #StudyTok #HND #BTS #Révisions
```

### Posting tips
1. **Add a sound.** Carousels with a trending sound get more reach. Pick an upbeat one that's popular in Cameroon right now and keep it quiet behind the slides.
2. **Answer comments in the first hour.** Reply to as many comments as you can, especially guesses on the quiz.
3. **Pin a comment** asking "Which level are you? O/L, A/L, HND or BTS?" to keep people talking.
4. **Turn the answer into the next post.** Reply to a comment with a short video or a single slide of Ollie explaining *3x + 5 = 20 → 3x = 15 → x = 5*.
5. **Post the French version separately**, a day or two later, instead of mixing both languages in one carousel.
6. **Test the hook.** Post later carousels with a different slide 01 hook from the list, and keep whichever gets the most swipes and follows.
7. **Pick the post time by testing.** Evenings after school are a sensible start, but check your own TikTok analytics after a few posts and follow what they show.

---

# Ideas for the next carousels (same world, same style)

Each one reuses the Style Block, so the account looks like one series:

- **"Ollie explains in 5 slides"**: one hard GCE topic, broken down simply. Shows the tutor in action.
- **"Which subject are you?"**: Maths, Biology, Chemistry, Physics as character cards. People comment and tag friends.
- **"Study streak challenge"**: "Day 1 of revising with Ollie". A series that brings people back.
- **"Spot the mistake"**: a worked answer with one error. Great for comments.
- **"Behind the scenes"**: "We're building a study app for Cameroon. Here's Ollie's first sketch." Builds trust before launch.
