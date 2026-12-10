# Onboarding images: Ollie hero poses and stickers

New pictures for the 6-slide onboarding (design canvas: "BoshPlus onboarding — 6 slides"). The slides already work with
Ollie's current poses. Each picture below replaces the pose that slide uses today, so they can arrive one at a time.

| Slide | Uses today | New picture |
| --- | --- | --- |
| 1 · Welcome | `mascot-wave` | `onboarding-welcome.png` |
| 2 · Learn on a path | `mascot-reading` | `onboarding-path.png` |
| 3 · Ask Professor Ollie | `mascot-voice` | `onboarding-ask.png` |
| 4 · Practise like exam day | `mascot-exam` | `onboarding-exam.png` |
| 5 · Practical Lab | `mascot-lab-cheer` | `onboarding-lab.png` |
| 6 · Every day counts | `streak-03` | `onboarding-streak.png` |

## How to generate them

- **Keep Ollie the same in every image:** attach `assets/images/mascot/mascot-celebrate.png` (or any current Ollie
  image) as the reference image, and say "same character as the reference".
- **Only Ollie and what he holds:** the app draws the coloured background, the cards, the stickers and all the words.
  No text, numbers, letters, background scene or ground shadow in the image.
- **Format:** PNG with a transparent background, square, 1024 × 1024 or larger. Full body, centred, feet near the bottom
  edge, a little space around him. He sits on a soft pastel background in the app (lavender, sky blue, pink, yellow,
  mint, peach), so keep his colours strong and his outline clean.
- **Where to put them:** `assets/images/onboarding/` with the names in the table.

## Style (already included in every prompt below)

> Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large
> orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. Glossy 3D cartoon
> render, soft studio lighting, vibrant saturated colours, clean outlines, friendly and energetic. Full body, centred,
> isolated on a fully transparent background, no ground shadow, no text, no numbers, no letters, no background scene.
> Square image.

## Hero poses

### 1. Welcome: jumping in to say hello (`onboarding-welcome.png`)

```
Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He is jumping into the air with joy, one wing waving hello high above his head and the other wing open wide in welcome, a small purple school backpack on his back, beak open in a big friendly smile, a few small gold sparkles around him. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines. Full body, centred, isolated on a fully transparent background, no ground shadow, no text, no numbers, no letters, no background scene. Square image.
```

### 2. Learn on a path: following the quest map (`onboarding-path.png`)

```
Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He is striding forward like an explorer, holding open a large old paper treasure map with both wings; the map shows a winding dotted trail with small round green checkpoints and a red pin at the end (no writing on the map). A small brass compass hangs from his neck. Curious, excited expression. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines. Full body, centred, isolated on a fully transparent background, no ground shadow, no text, no numbers, no letters, no background scene. Square image.
```

### 3. Ask Professor Ollie: explaining with his headset (`onboarding-ask.png`)

```
Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He wears a black headset with a small microphone at his beak. One wing is raised with the feather tip pointing up as if making a clear point, the other wing holds an open notebook surrounded by a glowing violet scanning frame (four rounded corner brackets). Warm, patient, teacher-like smile. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines. Full body, centred, isolated on a fully transparent background, no ground shadow, no text, no numbers, no letters, no background scene. Square image.
```

### 4. Practise like exam day: ready with a ticked paper (`onboarding-exam.png`)

```
Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He proudly holds up a sheet of exam paper marked with one big green tick (the paper has only faint grey lines, no writing), a yellow pencil tucked behind his ear, and a small silver stopwatch hanging from a strap on his other wing. Confident, determined expression, chest puffed out. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines. Full body, centred, isolated on a fully transparent background, no ground shadow, no text, no numbers, no letters, no background scene. Square image.
```

### 5. Practical Lab: titration time (`onboarding-lab.png`)

```
Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He wears a clean white lab coat over his feathers and clear safety goggles pushed up on his cap. He holds a glass conical flask with bright pink liquid up to eye level, carefully, with a tiny drop falling into it from above, and looks amazed and delighted. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines. Full body, centred, isolated on a fully transparent background, no ground shadow, no text, no numbers, no letters, no background scene. Square image.
```

### 6. Every day counts: streak party (`onboarding-streak.png`)

```
Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He is high-fiving a friendly cartoon orange flame character (a cute smiling flame with small arms, no face text), both mid-jump, with a few pieces of colourful confetti around them. Joyful, celebrating expression. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines. Full body, centred, isolated on a fully transparent background, no ground shadow, no text, no numbers, no letters, no background scene. Square image.
```

## Stickers (optional)

Small 3D icons for the floating stickers on the slides. Attach one of the current 3D icons from
`assets/images/icons/` as the style reference so they match. PNG, transparent background, square, 512 × 512.
Save as `assets/images/onboarding/sticker-<name>.png`.

### 7. Map (`sticker-map.png`)

```
A single glossy 3D cartoon icon: a small rolled-open paper treasure map with a dotted trail and a red location pin standing on it. Same style as the reference icon: rounded shapes, soft studio lighting, vibrant saturated colours, slight top-down three-quarter view. Isolated on a fully transparent background, no shadow, no text, no letters, no numbers. Square image.
```

### 8. Marked paper (`sticker-paper.png`)

```
A single glossy 3D cartoon icon: one sheet of paper with faint grey lines and a big bold green tick on it, with a red pen lying diagonally across the corner. Same style as the reference icon: rounded shapes, soft studio lighting, vibrant saturated colours, slight top-down three-quarter view. Isolated on a fully transparent background, no shadow, no text, no letters, no numbers. Square image.
```

### 9. Flask (`sticker-flask.png`)

```
A single glossy 3D cartoon icon: a glass conical flask half full of bright pink liquid with a few bubbles rising, a small cork-free open neck. Same style as the reference icon: rounded shapes, soft studio lighting, vibrant saturated colours, slight three-quarter view. Isolated on a fully transparent background, no shadow, no text, no letters, no numbers. Square image.
```

### 10. Party popper (`sticker-party.png`)

```
A single glossy 3D cartoon icon: a party popper bursting with colourful confetti and curly streamers in violet, yellow, mint and orange. Same style as the reference icon: rounded shapes, soft studio lighting, vibrant saturated colours, slight three-quarter view. Isolated on a fully transparent background, no shadow, no text, no letters, no numbers. Square image.
```
