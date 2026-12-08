# Ollie's welcome animation: prompts

The animation in the Home "Up next" card. Today it is three separate clips joined together (peek in, fly in with books,
wave), each 9 frames. They were made separately, so Ollie changes between them: he wears a jacket in the first clips and
not in the last, his size jumps, and the moves do not flow into each other.

The fix is to make the whole welcome as **one continuous animation of one character in one outfit**, start to finish.

## How to make it

1. **First, make Ollie's reference picture** (prompt A). Every other prompt says "same character as the reference": attach
   this picture each time, so his outfit, colours and proportions never change. If you would rather keep the existing look,
   attach `assets/images/mascot/mascot-wave.webp` instead and skip prompt A.
2. **Then make the animation as one video** (prompt B) with a video tool that accepts a reference image (for example Veo,
   Kling, Runway or Sora). One video means one outfit and one smooth motion.
3. If your tool only makes short clips, use prompts C1 to C3 instead. Each clip **starts on the exact pose the previous one
   ended on**. Give the tool the last frame of the previous clip as the first frame of the next.
4. Send me the video file(s). I will cut out the background, crop to Ollie, and turn it into the animated picture the app
   uses (about 12 frames a second, small enough for phones). It goes into the card at one fixed size, so the card never
   moves.

### Settings for every clip

- **Square, 1:1**, at least 1080 × 1080, 24 or 30 frames a second.
- **Plain bright green background (#00FF00)**, flat and even, with no shadows on it. I remove it, so Ollie can sit on the
  navy card. Nothing in Ollie may be that green.
- **Camera locked**: no zoom, no pan, no cuts. Only Ollie moves.
- **No text, letters, numbers or logos** anywhere (the books' covers and the cap are plain).
- Ollie stays fully inside the frame at the end (the wave), feet near the bottom edge, with a little space around him.

## Ollie's look (already in every prompt below)

> Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large
> orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. No jacket, no gown, no
> clothes: only the cap and glasses. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean
> outlines, friendly and energetic.

---

## A. Reference picture (`ollie-reference.png`)

```
Character reference sheet of Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. No jacket, no gown, no clothes: only the cap and glasses. He stands facing the viewer, wings relaxed at his sides, friendly smile, holding two plain closed books (one red, one green, no writing on them) under one wing. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines. Full body, centred, on a plain flat bright green (#00FF00) background, no shadow, no text, no letters, no numbers. Square image, 1024 x 1024.
```

## B. The whole welcome as one video (6 seconds, `ollie-welcome.mp4`)

```
Same character as the reference image: Ollie, a cute cartoon owl mascot with bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. No jacket, no gown, no clothes: only the cap and glasses, exactly the same in every frame. He carries two plain closed books (one red, one green, no writing).

One continuous 6-second shot, locked camera, plain flat bright green (#00FF00) background, square 1:1:
0.0-1.5 s: the frame is empty, then Ollie's head and cap slowly peek in from the right edge, his eyes looking around curiously, a small playful blink.
1.5-3.5 s: he pops out and flies into the centre of the frame, wings flapping, the books held under one wing, a happy expression, a gentle arc, then he lands softly on his feet in the lower middle of the frame.
3.5-6.0 s: standing on the spot, he waves hello with his free wing, two or three friendly waves, smiling and bobbing slightly, the books still under his other wing. The last frame matches the start of the wave, so the wave can loop.

Smooth, bouncy, Pixar-like animation, consistent proportions and size throughout. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines. No text, no letters, no numbers, no logos, no shadow on the background, no other characters, no camera movement.
```

## C. The same welcome in three short clips (only if your tool cannot make 6 seconds)

### C1. Peek in (`ollie-welcome-1-peek.mp4`, 2 seconds)

```
Same character as the reference image: Ollie, a cute cartoon owl mascot with bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. No jacket, no gown, no clothes: only the cap and glasses. He holds two plain closed books (one red, one green, no writing).

2-second shot, locked camera, plain flat bright green (#00FF00) background, square 1:1. The frame starts empty; Ollie's head and cap slowly peek in from the right edge, his eyes look around curiously and he blinks once. Last frame: half of Ollie visible at the right edge, ready to fly in. Smooth bouncy cartoon animation. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours. No text, no letters, no numbers, no shadow, no camera movement.
```

### C2. Fly in and land (`ollie-welcome-2-arrive.mp4`, 2 seconds, starts on the last frame of C1)

```
Same character and outfit as the reference image and as the first frame: Ollie the royal-blue owl with round black glasses and a navy graduation cap with a gold tassel, no jacket or clothes, two plain closed books (red and green) under one wing.

2-second shot, locked camera, plain flat bright green (#00FF00) background, square 1:1. Starting exactly from the first frame, Ollie pops out from the right edge and flies into the centre in a gentle arc, wings flapping, books held under one wing, happy expression, then lands softly on his feet in the lower middle of the frame. Last frame: standing still, facing the viewer, smiling. Smooth bouncy cartoon animation, same size and proportions throughout. Glossy 3D cartoon render. No text, no letters, no numbers, no shadow, no camera movement.
```

### C3. Wave hello (`ollie-welcome-3-wave.mp4`, 2.5 seconds, starts on the last frame of C2, loops)

```
Same character and outfit as the reference image and as the first frame: Ollie the royal-blue owl with round black glasses and a navy graduation cap with a gold tassel, no jacket or clothes, two plain closed books (red and green) under one wing.

2.5-second shot, locked camera, plain flat bright green (#00FF00) background, square 1:1. Starting exactly from the first frame, Ollie stands on the spot in the lower middle of the frame and waves hello with his free wing, two or three friendly waves, smiling and bobbing slightly, books still under his other wing. The last frame is the same as the first frame, so it loops seamlessly. Smooth bouncy cartoon animation. Glossy 3D cartoon render. No text, no letters, no numbers, no shadow, no camera movement.
```

## Checklist before sending

- The same outfit in every frame: cap and glasses, **no jacket**.
- The same size: he doesn't grow or shrink between parts.
- The background is one flat green, with no shadow under Ollie.
- No writing on the books or anywhere else.

---

## With ChatGPT (it makes pictures, not videos): a sprite sheet

ChatGPT's image tool cannot draw a moving GIF directly. What it does well is **one picture holding all the frames in a
grid** (a sprite sheet). Because every frame is drawn in the same picture, Ollie keeps the same outfit and size in all of
them. Send me that picture: I cut the grid into frames, remove the green and join them into the animation the app plays.
(If ChatGPT offers to "make a GIF" with code instead, say no: it will draw a rough cartoon, not Ollie.)

1. Start a **new chat**, attach `ollie-reference.png` (prompt A) or `assets/images/mascot/mascot-wave.webp`.
2. Paste prompt D. If a frame comes out wrong, ask "redo the sheet, keep everything the same but fix frame N".
3. Ask for the picture **at the highest size it can make**.

### D. The whole welcome as one sprite sheet (`ollie-welcome-sheet.png`)

```
Using the attached image as the exact character reference, draw an animation sprite sheet of Ollie, a cute cartoon owl mascot: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, and a navy graduation cap with a gold tassel. No jacket, no gown, no clothes: only the cap and glasses, identical in every frame. He carries two plain closed books (one red, one green, no writing).

Layout: one square image divided into an exact 4 x 4 grid of 16 equal square cells, read left to right, top to bottom. No borders, no gaps, no numbers, no labels between or inside the cells. Every cell has the same plain flat bright green (#00FF00) background with no shadow. Ollie is drawn at the same size in every cell, and the camera never moves.

Frames:
Row 1 (frames 1-4), peek in: frame 1 only the tip of his cap at the right edge of the cell; frame 2 his cap and eyes peek in from the right edge; frame 3 half his head and glasses visible, looking around curiously; frame 4 he blinks, half his body visible at the right edge.
Row 2 (frames 5-8), fly in: frame 5 he pops out from the right edge, wings up; frame 6 flying left towards the centre, wings down, books under one wing; frame 7 wings up again, nearly at the centre, happy face; frame 8 above the centre, wings spread, starting to land.
Row 3 (frames 9-12), land: frame 9 feet touching down in the lower middle of the cell, wings out for balance; frame 10 a small squash on landing; frame 11 standing up straight, facing the viewer, smiling; frame 12 lifting his free wing to wave.
Row 4 (frames 13-16), wave hello on the spot (this row loops): frame 13 wing up and out to his side; frame 14 wing tilted inwards; frame 15 wing out again; frame 16 wing tilted inwards, the same pose as frame 12 so the wave loops smoothly. His feet stay on the same spot in every frame of rows 3 and 4.

Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines, smooth bouncy movement between frames. No text, no letters, no numbers, no logos anywhere.
```

### If the 16 frames come out too small or inconsistent

Ask for three sheets instead, one at a time in the same chat, each a **2 x 2 grid of 4 frames**: row 1 of prompt D (peek),
then rows 2 and 3 (fly in and land, as two sheets), then row 4 (wave). Start each request with "same character, same
outfit, same size and same green background as the previous sheet".
