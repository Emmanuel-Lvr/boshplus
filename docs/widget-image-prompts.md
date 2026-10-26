# Home-screen widget images: fun scenes with Ollie

Twelve pictures for the redesigned iOS home-screen widgets. Each picture **is the whole widget background**: a fun scene
with Ollie in it. The widget writes on top of it: the streak ("🔥 51 days" style, as an icon and number), one short line from
Ollie ("Miss you already!") and the week of ticks. So every picture needs a **calm, empty area** where that text goes, in a
**deep, rich colour** (deep blue, purple, teal, magenta) so white and orange text reads clearly on it.

There are six moods, and each mood needs two framings:

- **Medium widget (wide):** the text goes on the **left half**, Ollie and the fun part of the scene on the **right third**.
- **Small widget (square):** the text goes in the **top 40 %**, Ollie fills the **bottom 60 %**, big and close.

| Mood | When the widget shows it | Scene | Files |
|---|---|---|---|
| 1. Done | Studied today, streak safe | Ollie relaxing in a hammock between two moons, reading | `medium-done.png`, `small-done.png` |
| 2. Ready | Has a streak, hasn't studied yet today | Ollie surfing a wave on a giant book | `medium-ready.png`, `small-ready.png` |
| 3. Miss you | Evening, the streak ends at midnight | Ollie at a rainy window with cocoa, waiting for you | `medium-miss.png`, `small-miss.png` |
| 4. New | New student, no streak yet | Ollie the astronaut, about to take off | `medium-new.png`, `small-new.png` |
| 5. Welcome back | Had a streak and lost it | Ollie popping out of a gift box | `medium-back.png`, `small-back.png` |
| 6. Milestone | A streak milestone (7, 14, 30, 50, 100 days…) | Ollie riding a rocket through fireworks | `medium-milestone.png`, `small-milestone.png` |

## How to generate them

- **Keep Ollie identical in every image:** attach `assets/images/mascot/mascot-celebrate.png` (or another current Ollie
  picture) as the reference and keep "same character as the reference" in the prompt.
- **Sizes:** medium **1792 × 1024** (wide, 16:9), small **1024 × 1024** (square). Full-bleed: the scene reaches every edge, no
  border, no rounded corners (the widget rounds them).
- **Leave the text area empty:** no objects, faces, stars or bright spots there, only a smooth deep colour or a soft gradient.
- **No text, letters or numbers anywhere** in the image.
- **Save them** in `assets/images/widgets/` with the file names above. I'll shrink and compress them (iOS widgets have a tight
  memory limit), so generate at full quality.
- **Your own style:** BoshPlus's Ollie and BoshPlus colours, nothing copied from another app's mascot or art.

## The style (already in every prompt below)

> Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big
> round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel.
> Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters,
> no numbers anywhere in the image.

---

## 1. Done: studied today, streak safe

### `medium-done.png` (1792 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He lies happily in a cosy striped hammock strung between two glowing crescent moons, reading an open book, eyes smiling, one foot dangling, a mug beside him, completely relaxed after a good day of study. Background: a smooth deep-indigo night sky fading to rich purple, a few soft glowing stars only around Ollie. Wide 16:9 image, full-bleed. Ollie and the hammock sit in the right third; the left half is an empty, smooth deep-indigo area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

### `small-done.png` (1024 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, and a navy graduation cap with a gold tassel. Close-up: he lies back in a cosy striped hammock, hugging an open book to his chest, eyes happily closed, a big content smile. Background: a smooth deep-indigo night sky fading to rich purple, a glowing crescent moon peeking in at one side. Square image, full-bleed. Ollie fills the bottom 60 % of the image and is cut off by the bottom edge; the top 40 % is an empty, smooth deep-indigo area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

## 2. Ready: has a streak, hasn't studied yet today

### `medium-ready.png` (1792 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He is surfing a big curling turquoise wave on a giant open book used as a surfboard, wings out for balance, graduation cap tassel flying, a huge excited grin, a few water splashes around him. Background: a smooth deep ocean-blue sky with a gentle gradient to teal near the wave. Wide 16:9 image, full-bleed. Ollie and the wave sit in the right third; the left half is an empty, smooth deep ocean-blue area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

### `small-ready.png` (1024 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, and a navy graduation cap with a gold tassel. Close-up: he rides a giant open book like a surfboard on a curling turquoise wave, leaning forward with a huge excited grin, splashes sparkling around him. Background: a smooth deep ocean-blue sky. Square image, full-bleed. Ollie and the wave fill the bottom 60 % of the image and are cut off by the bottom edge; the top 40 % is an empty, smooth deep ocean-blue area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

## 3. Miss you: evening, the streak ends at midnight

### `medium-miss.png` (1792 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He sits on a cosy window seat at night, wrapped in a soft knitted blanket, holding a warm mug of cocoa, chin on the window sill, gazing out with big hopeful puppy-dog eyes, as if waiting for a friend to come back; raindrops on the glass, a small warm desk lamp glowing beside him, a stack of books next to him. Background: a smooth deep-purple evening sky seen through the window, gently fading to dark blue. Wide 16:9 image, full-bleed. Ollie and the window seat sit in the right third; the left half is an empty, smooth deep-purple area with nothing in it (text will be placed there). Glossy 3D cartoon render, sweet and a little wistful but still cute and funny, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

### `small-miss.png` (1024 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, and a navy graduation cap with a gold tassel. Close-up: wrapped in a soft knitted blanket, he presses his face and wings against a rainy window, big hopeful puppy-dog eyes looking out, a warm mug of cocoa in his wings, raindrops running down the glass in front of him. Background: a smooth deep-purple evening sky. Square image, full-bleed. Ollie fills the bottom 60 % of the image and is cut off by the bottom edge; the top 40 % is an empty, smooth deep-purple area with nothing in it (text will be placed there). Glossy 3D cartoon render, sweet and a little wistful but still cute and funny, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

## 4. New: new student, no streak yet

### `medium-new.png` (1792 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap worn on top of a clear astronaut helmet. He stands proudly in a cute white-and-blue astronaut suit next to a small shiny cartoon rocket shaped like a pencil, giving a thumbs up, ready for his first adventure, a couple of tiny planets floating nearby. Background: a smooth deep-violet space sky fading to midnight blue, a few soft stars only around Ollie. Wide 16:9 image, full-bleed. Ollie and the rocket sit in the right third; the left half is an empty, smooth deep-violet area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

### `small-new.png` (1024 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, and a navy graduation cap. Close-up: he wears a cute white-and-blue astronaut suit and a clear round helmet, waving excitedly at the viewer, eyes sparkling with wonder, a tiny planet floating beside him. Background: a smooth deep-violet space sky. Square image, full-bleed. Ollie fills the bottom 60 % of the image and is cut off by the bottom edge; the top 40 % is an empty, smooth deep-violet area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

## 5. Welcome back: had a streak and lost it

### `medium-back.png` (1792 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He bursts joyfully out of a big gift box wrapped in yellow paper with a blue ribbon, wings wide open for a hug, beak open in a happy "welcome back!" shout, colourful confetti popping around him. Background: a smooth deep-magenta sky fading to rich purple. Wide 16:9 image, full-bleed. Ollie and the gift box sit in the right third; the left half is an empty, smooth deep-magenta area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

### `small-back.png` (1024 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, and a navy graduation cap with a gold tassel. Close-up: he pops out of a yellow gift box with a blue ribbon, wings wide open for a big hug, a huge happy smile, confetti bursting around his head. Background: a smooth deep-magenta sky. Square image, full-bleed. Ollie and the box fill the bottom 60 % of the image and are cut off by the bottom edge; the top 40 % is an empty, smooth deep-magenta area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

## 6. Milestone: a streak milestone

### `medium-milestone.png` (1792 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He rides a shiny red-and-gold cartoon rocket soaring upward through a sky of colourful fireworks, one wing raised in victory, a gold medal around his neck flapping in the wind, beak open in a joyful cheer. Background: a smooth deep-navy night sky with a glow of purple, fireworks only around Ollie. Wide 16:9 image, full-bleed. Ollie, the rocket and the fireworks sit in the right third; the left half is an empty, smooth deep-navy area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and triumphant, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```

### `small-milestone.png` (1024 × 1024)

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, and a navy graduation cap with a gold tassel. Close-up: he rides a shiny red-and-gold cartoon rocket, one wing raised in victory, a gold medal around his neck, beaming with pride, colourful fireworks bursting beside him. Background: a smooth deep-navy night sky. Square image, full-bleed. Ollie and the rocket fill the bottom 60 % of the image and are cut off by the bottom edge; the top 40 % is an empty, smooth deep-navy area with nothing in it (text will be placed there). Glossy 3D cartoon render, playful and triumphant, vibrant saturated colours, soft lighting, clean shapes. No text, no letters, no numbers anywhere in the image.
```
