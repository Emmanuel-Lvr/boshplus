# Ollie's new animations: GIF prompts

A complete new set of Ollie's animations, replacing every old one. All of them use **one Ollie in one outfit**, so he
never changes clothes, size or face from one animation to the next.

## How to make them (in ChatGPT)

1. Start **one new chat** and keep using it for every animation, so ChatGPT remembers Ollie.
2. Paste **prompt 0** first. It creates Ollie's master picture. Check it carefully: every animation copies it.
3. Then paste the animations one at a time, starting with 1. Each prompt has two parts:
   - **Poses:** ChatGPT draws 2 to 4 still pictures of Ollie from the master.
   - **Animation:** ChatGPT uses code to move those same pictures into a GIF, so Ollie cannot change between frames.
4. Download each GIF with the file name given, and send them to me. I'll trim them, make them small enough for phones,
   and put each one where the old one was.

If one comes out wrong, reply in the same chat: "Redo ollie-wave.gif: the wave is too fast" (or whatever is wrong).

### Rules that apply to every GIF (already in prompt 0, so ChatGPT keeps them)

- 512 × 512, transparent background, no shadow, no text, letters or numbers anywhere.
- Ollie the same size in every GIF: 420 px tall when standing, feet on a line 470 px from the top.
- Smooth ease-in-out motion, 60 to 80 ms per frame.
- Loops forever unless the prompt says "plays once".

---

## 0. Ollie's master picture (paste first)

```
For this whole chat, you are making animations of one character, Ollie. Every image and GIF must show exactly this character, identical every time:

Ollie, a cute cartoon owl mascot and professor: bright royal-blue feathers, white face and chest, big round black glasses, large orange-amber eyes, small yellow beak, yellow feet, a navy graduation cap with a gold tassel, a navy academic gown with gold trim worn open over his white chest, and small black headphones with a microphone. Always this exact outfit: cap, glasses, gown and headphones, never anything else and never without them. Glossy 3D cartoon render, soft studio lighting, vibrant saturated colours, clean outlines, friendly and energetic.

Rules for every GIF in this chat: 512 x 512 pixels, fully transparent background, no shadow, no text, no letters, no numbers. Make the poses as separate still PNG images first, then build the GIF with Python (Pillow) by moving, rotating and scaling only those PNGs: never draw a new picture for each frame. Trim every pose to Ollie and scale all poses by the same factor so Ollie is 420 px tall when standing, with his feet on a line 470 px from the top. Use disposal=2, smooth ease-in-out timing, and loop forever unless I say "plays once".

Now draw the master: Ollie standing, facing the viewer, smiling, wings relaxed at his sides, full body, centred, 1024 x 1024 PNG with a transparent background. Call it "master". Show it to me.
```

---

## Home "Up next" card: the welcome (these three play one after another)

### 1. Peek in (`ollie-peek.gif`, plays once)

```
Poses (same Ollie as the master, same outfit): "peek", Ollie leaning sideways as if peeking round a corner, head tilted, curious happy eyes, one wing raised near his face.

GIF ollie-peek.gif, 16 frames, 60 ms each, plays once: "peek" slides in from the right edge until only the left half of Ollie is inside the frame, with a small curious head tilt back and forth near the end.
```

### 2. Fly in and land (`ollie-arrive.gif`, plays once)

```
Poses (same Ollie, same outfit): "fly", Ollie in mid-air, both wings raised high, legs tucked, two plain closed books (one red, one green, no writing) under his left wing, happy face. "stand-books", the master pose with the same two books under his left wing.

GIF ollie-arrive.gif, 20 frames, 60 ms each, plays once: starts exactly where ollie-peek.gif ended. "fly" leaves the right edge and travels in a gentle arc into the centre, bobbing 8 px up and down. Then switch to "stand-books", landing on the feet line with a short squash (95% height, 105% width for 2 frames) and back to normal.
```

### 3. Wave hello (`ollie-wave.gif`, loops)

```
Poses (same Ollie, same outfit, books under his left wing): "wave-up", standing with his right wing raised high in a wave, big smile. "wave-in", the same but the right wing tilted inwards towards his head.

GIF ollie-wave.gif, 16 frames, 80 ms each, loops: Ollie on the feet line in the centre, alternating wave-up, wave-up, wave-in, wave-in, with a gentle 4 px up-and-down bob. The last frame flows into the first.
```

## Ollie the tutor

### 4. Carrying books (`ollie-books.gif`, loops)

```
Poses (same Ollie, same outfit): "books-a", standing holding a small stack of three plain books (red, green, blue, no writing) in both wings, smiling. "books-b", the same with the stack lifted slightly and eyes looking up happily.

GIF ollie-books.gif, 16 frames, 80 ms each, loops: alternate books-a and books-b with a gentle 4 px bob, as if proudly showing his books.
```

### 5. Explaining (`ollie-explaining.gif`, loops)

```
Poses (same Ollie, same outfit): "point-up", standing with two plain books under his left wing and a thin wooden pointer in his right wing pointing up and to the right, mouth open as if talking. "point-mid", the same with the pointer lowered to shoulder height.

GIF ollie-explaining.gif, 16 frames, 80 ms each, loops: alternate point-up and point-mid smoothly with a gentle 4 px bob, like a teacher explaining.
```

### 6. Reading (`ollie-reading.gif`, loops)

```
Poses (same Ollie, same outfit): "read-a", standing holding a sheet of paper with a red tick mark on it (no words or letters) in both wings, reading it closely. "read-b", the same with his head tilted the other way and eyebrows raised, interested.

GIF ollie-reading.gif, 16 frames, 90 ms each, loops: alternate read-a and read-b with a slow 3 px bob, as if reading carefully.
```

### 7. Preparing an answer (`ollie-answering.gif`, loops)

```
Poses (same Ollie, same outfit): "answer-a", standing with two plain books under his left wing and his right wing open towards the viewer, palm up, as if saying "here is how". "answer-b", the same with the right wing moved slightly higher and a bigger smile.

GIF ollie-answering.gif, 16 frames, 80 ms each, loops: alternate answer-a and answer-b with a gentle 4 px bob.
```

### 8. Listening (`ollie-listening.gif`, loops)

```
Poses (same Ollie, same outfit): "listen-a", standing with his right wing cupped against his headphones, eyes focused, small smile, three small curved blue sound-wave lines beside his head. "listen-b", the same with the sound-wave lines larger and brighter.

GIF ollie-listening.gif, 16 frames, 80 ms each, loops: alternate listen-a and listen-b, with a slow 2-degree head tilt back and forth.
```

### 9. Thinking (`ollie-thinking.gif`, loops)

```
Poses (same Ollie, same outfit): "think-a", standing with his right wing under his chin, eyes looking up thoughtfully. "think-b", the same with his eyes looking to the other side and a small question-mark-shaped curl of light blue sparkles above his head (no letters).

GIF ollie-thinking.gif, 16 frames, 100 ms each, loops: alternate think-a and think-b slowly with a 3 px bob.
```

### 10. Idea / hint (`ollie-hint.gif`, loops)

```
Poses (same Ollie, same outfit): "hint-a", standing with his right wing raised, one feather pointing up, eyes wide, a glowing yellow light bulb above his head. "hint-b", the same with the light bulb glowing brighter with small rays around it and a bigger smile.

GIF ollie-hint.gif, 16 frames, 80 ms each, loops: alternate hint-a and hint-b, the light bulb pulsing gently, with a 4 px bob.
```

### 11. Well done (`ollie-done.gif`, loops)

```
Poses (same Ollie, same outfit): "done-a", standing with two plain books under his left wing giving a thumbs up with his right wing, eyes happily closed, one small gold star sparkle beside him. "done-b", the same with the thumbs up raised higher and two gold star sparkles.

GIF ollie-done.gif, 16 frames, 80 ms each, loops: alternate done-a and done-b with a cheerful 6 px bounce.
```

## Results and special screens

### 12. Trophy (`ollie-trophy.gif`, loops)

```
Poses (same Ollie, same outfit): "trophy-a", standing holding a shiny gold trophy cup up with both wings, big proud smile. "trophy-b", the trophy raised higher above his head, eyes happily closed, gold sparkles around the cup.

GIF ollie-trophy.gif, 16 frames, 80 ms each, loops: alternate trophy-a and trophy-b with a joyful 8 px bounce.
```

### 13. Premium (`ollie-premium.gif`, loops)

```
Poses (same Ollie, same outfit, but with a small shiny gold crown sitting on top of his graduation cap): "crown-a", standing proudly, wings on his hips, confident smile. "crown-b", the same with gold sparkles around the crown and one eye winking.

GIF ollie-premium.gif, 16 frames, 90 ms each, loops: alternate crown-a and crown-b with a gentle 4 px bob.
```

### 14. Locked (`ollie-locked.gif`, loops)

```
Poses (same Ollie, same outfit): "lock-a", standing holding a large shiny gold padlock in front of his chest with both wings, a friendly smile. "lock-b", the same with a gold sparkle on the padlock and his head tilted.

GIF ollie-locked.gif, 16 frames, 90 ms each, loops: alternate lock-a and lock-b with a gentle 3 px bob.
```

### 15. No connection (`ollie-offline.gif`, loops)

```
Poses (same Ollie, same outfit): "offline-a", standing holding a small smartphone in his right wing, looking at it with a puzzled face, a grey wifi symbol with a small red cross above the phone. "offline-b", the same with the phone shaken slightly to the side and his other wing scratching his head.

GIF ollie-offline.gif, 16 frames, 90 ms each, loops: alternate offline-a and offline-b with a small 2-degree wobble.
```

---

## Checklist for every GIF

- The same outfit as the master: cap, glasses, gown and headphones. Nothing missing, nothing extra (except the crown in
  Premium).
- The same size: he's 420 px tall when standing, with his feet on the same line.
- A transparent background, no shadow, no writing.
- It moves smoothly and loops without a jump (except peek and arrive, which play once).
