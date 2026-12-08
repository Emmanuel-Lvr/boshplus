# Practical Lab pictures, round 2 (every practical)

For the "every Form 5 and Upper Sixth practical" Lab (canvas https://claude.ai/artifact/9jigsrfcJGrDp1QMz27h9M). The lab
already has 22 equipment pictures, 13 tiles and 5 lab Ollie poses; these are the pieces the new engines use that it does
not have yet.

**Status (2026-11-29): all 18 received and in the app**, from `Documents/Codex/2026-11-29/files-pasted-by-the-user-practical/outputs/practical-lab-pictures-round-2`:
equipment trimmed to `assets/images/lab/lab-*.webp` (long side 640, or 900 for the metre rule and measuring cylinder),
tiles at 384 px in `assets/images/lab-tiles/`, all listed in `src/components/lab/pictures.ts` (`LAB_PICTURES`,
`LAB_ASPECT`, `LAB_TILES`). Six arrived under each other's names and were saved under the right ones (delivery tube, flame
loop, gas jar, splint, measure-plot tile, microscope tile). Not shown anywhere yet: the screens that use them are not built.

- **Part A** is realistic equipment for the bench, made exactly like the first 22 (`docs/app-images-lab.md`).
- **Part B** is glossy tiles for the Lab home, made exactly like the first 13 (`docs/app-images-lab-tiles.md`).

## How to make them

- PNG with a **fully transparent background**, square, 1024 × 1024, saved with the **file name given**.
- **Part A:** use the same chat as the first equipment pictures if you still have it. If not, attach
  `assets/images/lab/lab-burette.webp` and `lab-retort-stand.webp` as the style reference.
- **Part B:** attach `assets/images/lab-tiles/lab-tile-qualitative.webp` as the style reference.
- **Rules, scales, cylinders and slides stay blank.** The app draws the marks, numbers, liquids, cells and crystals on top,
  so readings stay exact.
- Glass must stay **see-through**. If one comes back with a white or grey box behind it, ask again for a transparent
  background.
- Drop them into the chat with their names, or send me the folder.

---

## Part A: bench equipment (realistic)

Every prompt ends with the same style line as round 1:

> Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth
> surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background,
> no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.

### Measure and plot (Hooke's law)

#### A1. Spring (`lab-spring.png`)
```
A single steel helical spring hanging perfectly vertically, tightly wound shiny silver coils, with a small hook at the top and a small hook at the bottom, unstretched, nothing attached. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

#### A2. Metre rule (`lab-metre-rule.png`)
```
A plain wooden metre rule standing perfectly upright, light natural wood with a thin dark edge, completely blank face with no marks, no scale and no numbers. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

#### A3. Slotted masses on a hanger (`lab-slotted-masses.png`)
```
A brass mass hanger with a hook at the top and a flat round base, carrying a stack of five slotted brass masses, each disc with a narrow slot cut to the centre, plain surfaces with nothing stamped on them. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### Step by step (copper(II) sulfate crystals)

#### A4. Evaporating basin (`lab-evaporating-basin.png`)
```
An empty white glazed porcelain evaporating basin, wide and shallow with a small pouring lip, seen slightly from above so the inside is visible. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

#### A5. Filter funnel with filter paper (`lab-filter-funnel.png`)
```
A clear glass filter funnel with a long narrow stem, standing upright, with a folded white filter paper cone sitting inside it, empty and dry. Clear transparent borosilicate glass with crisp white highlights and faint blue edges so it reads on any background. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

#### A6. Measuring cylinder (`lab-measuring-cylinder.png`)
```
An empty 100 cm³ glass measuring cylinder standing upright, with a small pouring spout and a hexagonal clear plastic base, completely plain glass with no graduation marks. Clear transparent borosilicate glass with crisp white highlights and faint blue edges so it reads on any background. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

#### A7. Spatula and glass rod (`lab-spatula-rod.png`)
```
A stainless steel laboratory spatula with a flat scoop end and a clear glass stirring rod, lying side by side diagonally, a small gap between them. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### Microscope and drawing

#### A8. Microscope slide with coverslip (`lab-slide.png`)
```
A clear glass microscope slide lying flat, seen from slightly above, with a thin square glass coverslip in the middle, both empty and clean, slightly frosted end on the slide left blank. Clear transparent glass with crisp white highlights and faint blue edges so it reads on any background. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### Test-tube analysis (flame and gas tests)

#### A9. Flame-test wire loop (`lab-flame-loop.png`)
```
A flame-test wire: a thin nichrome wire with a small closed loop at its tip, fixed into a short black handle, held diagonally, clean and silver-grey. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

#### A10. Boiling tube with bung and delivery tube (`lab-delivery-tube.png`)
```
An empty glass boiling tube standing upright, closed with a red rubber bung, a bent glass delivery tube coming out of the bung and curving down to the right, completely empty. Clear transparent borosilicate glass with crisp white highlights and faint blue edges so it reads on any background. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

#### A11. Wooden splint (`lab-splint.png`)
```
A single thin wooden splint held diagonally, plain light wood, its tip charred black and glowing faintly orange like an ember, with no flame. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

#### A12. Gas jar with lid (`lab-gas-jar.png`)
```
An empty tall glass gas jar standing upright with a flat ground-glass rim and a square glass cover plate resting on top. Clear transparent glass with crisp white highlights and faint blue edges so it reads on any background, completely plain glass with no markings. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

---

## Part B: Lab home tiles (glossy)

Every prompt ends with the same style line as the first 13 tiles:

> Glossy 3D icon illustration, soft studio lighting, vibrant saturated colours, smooth rounded friendly shapes, slight
> three-quarter perspective. Centred, isolated on a fully transparent background, no ground shadow, no background scene,
> no text, no letters, no numbers. Square image.

#### B1. Measure and plot (`lab-tile-measure-plot.png`)
```
A chunky shiny silver spring hanging from a small blue stand with a round gold mass on its hook, beside a small green graph card showing a rising straight line with three round dots on it. Glossy 3D icon illustration, soft studio lighting, vibrant saturated colours, smooth rounded friendly shapes, slight three-quarter perspective. Centred, isolated on a fully transparent background, no ground shadow, no background scene, no text, no letters, no numbers. Square image.
```

#### B2. Microscope and drawing (`lab-tile-microscope.png`)
```
A cute chunky blue and white school microscope, with a round pale card in front of it showing a simple pencil outline of a few plant cells, and a small yellow pencil leaning on the card. Glossy 3D icon illustration, soft studio lighting, vibrant saturated colours, smooth rounded friendly shapes, slight three-quarter perspective. Centred, isolated on a fully transparent background, no ground shadow, no background scene, no text, no letters, no numbers. Square image.
```

#### B3. Step by step: making crystals (`lab-tile-crystals.png`)
```
A round white porcelain evaporating basin holding a small cluster of bright sparkling blue copper sulfate crystals, a wisp of steam curling up and tiny gold sparkles around the crystals. Glossy 3D icon illustration, soft studio lighting, vibrant saturated colours, smooth rounded friendly shapes, slight three-quarter perspective. Centred, isolated on a fully transparent background, no ground shadow, no background scene, no text, no letters, no numbers. Square image.
```

#### B4. Flame tests (`lab-tile-flame-test.png`)
```
A cute Bunsen burner with a tall rounded flame split into bands of brick red, lilac, yellow and blue-green, and a small wire loop dipping into the side of the flame. Glossy 3D icon illustration, soft studio lighting, vibrant saturated colours, smooth rounded friendly shapes, slight three-quarter perspective. Centred, isolated on a fully transparent background, no ground shadow, no background scene, no text, no letters, no numbers. Square image.
```

#### B5. Gas tests (`lab-tile-gas-tests.png`)
```
A chunky glass test tube with bubbles rising through clear liquid and a delivery tube curving into a second test tube of milky white limewater, with a glowing wooden splint above giving off a small bright spark. Glossy 3D icon illustration, soft studio lighting, vibrant saturated colours, smooth rounded friendly shapes, slight three-quarter perspective. Centred, isolated on a fully transparent background, no ground shadow, no background scene, no text, no letters, no numbers. Square image.
```

#### B6. Redox titration (`lab-tile-redox.png`)
```
A short chubby glass burette with a blue tap filled with deep purple liquid, releasing one big purple drop into a round conical flask of pale green liquid that is just turning faint pink at the top, a tiny glowing star beside the drop. Glossy 3D icon illustration, soft studio lighting, vibrant saturated colours, smooth rounded friendly shapes, slight three-quarter perspective. Centred, isolated on a fully transparent background, no ground shadow, no background scene, no text, no letters, no numbers. Square image.
```

---

## Not needed: pictures the lab already has

Burette, retort stand, conical flask, white tile, pipette, wash bottle, beaker, test tube and rack, dropper bottle, Bunsen
burner, tripod and gauze, water bath, thermometer, stopwatch, microscope, pendulum, vernier calipers, micrometer, cells,
ammeter, resistor. The graph paper, onion cells and crystals on the boards are drawn by the app.
