# Website images: new Ollie pictures

Pictures for the marketing website (`website/`). They fill the places where the site still borrows an image from
somewhere else: the readiness check reuses "Ollie in exam gear" in eight places, and the new Contact, Help and Schools
pages borrow mascots made for other sections.

## How to generate them

- **Keep Ollie identical:** attach `website/public/mascot/mascot-wave.webp` (or `assets/images/mascot/mascot-celebrate.webp`)
  as the reference and keep "same character as the reference" in the prompt.
- **Transparent background**, like every other Ollie on the site (they float on coloured cards in light and dark mode).
  If your generator can't do transparency, ask for a plain white background and I'll cut it out.
- **Sizes:** square **1254 × 1254**, landscape **1536 × 1024** (the same as the existing mascot files).
- **No text, letters or numbers anywhere** (a chalkboard or a clipboard stays blank or uses simple ticks and shapes).
- **Save them** in `website/public/mascot/` with the file names below (PNG is fine). I'll convert them to WebP, shrink
  them and put them in place.

## The style (already in every prompt below)

> Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big
> round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel.
> Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent
> background. No text, no letters, no numbers anywhere in the image.

---

## Worth making first

### 1. `mascot-readiness.png` (1254 × 1254): the readiness check

Used on the home-page band, the tools hub card, the readiness pages and the end of blog posts (instead of the exam Ollie).

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. Full body, standing confidently, holding a mint-green clipboard in one wing showing three big ticks in boxes (simple shapes, no writing), and a shiny gold stopwatch in the other wing held up proudly, a determined, friendly grin, one foot tapping. Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent background. No text, no letters, no numbers anywhere in the image.
```

### 2–4. The result screen of the readiness check (1254 × 1254 each)

Shown next to the score ring, one per result.

`result-ready.png` (8–10 out of 10, "Looking ready"):

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. Full body, jumping for joy with both wings up, a shiny gold medal on a blue ribbon around his neck, eyes closed with a huge happy smile, a few colourful confetti pieces around him. Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent background. No text, no letters, no numbers anywhere in the image.
```

`result-onway.png` (5–7 out of 10, "On your way"):

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. Full body, climbing a short staircase made of colourful stacked books, halfway up, one wing giving a thumbs-up to the viewer, a confident, encouraging smile. Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent background. No text, no letters, no numbers anywhere in the image.
```

`result-build.png` (0–4 out of 10, "Time to build up"):

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. Full body, cheerfully rolling up imaginary sleeves next to a small stack of books with a glowing lightbulb floating above his head, a warm, motivated "let's do this" smile, kind and encouraging, never sad. Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent background. No text, no letters, no numbers anywhere in the image.
```

### 5. `mascot-teacher.png` (1536 × 1024): the Schools page

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He stands as a friendly teacher beside a small green chalkboard on an easel (the board is blank, or shows only a simple drawn atom and a triangle), pointing at it with a wooden pointer. In front of him, three small, round, colourful owl students (one pink, one teal, one orange, each with glasses) sit at little wooden desks, one raising a wing eagerly. Warm, happy classroom feel. Landscape image, the whole group centred. Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent background. No text, no letters, no numbers anywhere in the image.
```

### 6. `mascot-mail.png` (1254 × 1254): the Contact page

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. Full body, happily holding up a big white envelope sealed with a small red heart, waving with the other wing, a warm welcoming smile, two small paper planes flying around him. Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent background. No text, no letters, no numbers anywhere in the image.
```

## Nice to have

### 7. `mascot-help.png` (1254 × 1254): the Help centre

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He sits behind a small friendly help desk wearing a headset with a microphone, holding up a bright orange-and-white lifebuoy ring, an attentive, helpful smile. Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent background. No text, no letters, no numbers anywhere in the image.
```

### 8. `mascot-team.png` (1536 × 1024): the About page

```
Ollie, a cute cartoon owl mascot, same character as the reference: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. He stands in the middle of a happy group photo with four small, round, colourful owl friends (pink, teal, orange and purple, each with glasses), all smiling at the viewer, wings around each other's shoulders, one friend holding a book and one a small laptop. Landscape image, the group centred. Glossy 3D cartoon render, playful and joyful, vibrant saturated colours, soft lighting, clean shapes. Transparent background. No text, no letters, no numbers anywhere in the image.
```

## Not to generate

These should be real, not AI-made:

- **Team photos** for the About page: your own photos.
- **Testimonials:** real students' first names and quotes, with their permission (a photo is optional).
- **App screenshots** for the Download page: taken from the real app, so they show what students actually get.
- **The store QR code:** made from the real store link at launch.
- **Blog covers:** wait until the posts are written, so each picture matches its post.
