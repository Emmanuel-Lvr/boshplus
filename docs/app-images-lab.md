# Practical Lab equipment pictures

For the Practical Lab trainer (design canvas "Practical Lab trainer"). Realistic equipment, each on its own transparent
background, so the screens look like a real school laboratory.

## How to make them

- PNG with a **fully transparent background**, square, 1024 × 1024, saved with the **file name given**.
- Make them all in **one chat**, so they share the same lighting and look. Attach `lab-burette.png` as the style reference
  for the rest once you are happy with it.
- **Glassware is empty, with no markings.** The app draws the liquid, the scale, the numbers, the meniscus and every colour
  change on top, so readings stay exact and the liquids can move.
- Glass must stay **see-through**. If an image comes back with a white or grey box behind the glass, ask again for a
  transparent background, or send it as it is and tell me.
- Send me the folder, or drop the pictures into the chat with their names.

Every prompt ends with the same style line:

> Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth
> surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background,
> no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.

## Status (2026-11-19)

**All 22 received and in the app**, trimmed to `assets/images/lab/lab-*.webp` (from the user's
`Documents/Codex/2026-11-17/files-pasted-by-the-user-png/outputs`), listed in `src/components/lab/pictures.ts`.

- **Titration bench** (end-point trainer, full titration): retort stand, burette, conical flask and white tile are the
  pictures; the acid level, meniscus, scale numbers, falling drop and the flask's colour are drawn on top, measured to the
  pictures (`BURETTE_GEOMETRY`, `flaskLiquidPath`). Set-up questions show the beaker, pipette and dropper bottle.
- **Test tubes** (ion tests, food tests): the test-tube picture with the liquid and precipitate drawn inside it.
- **"On your bench" rows**: ion tests (rack, dropper bottles, wash bottle), food tests (rack, reagents, water bath,
  beaker), circuit builder and resistor station (cells, resistor, ammeter, voltmeter), planning (water bath, thermometer,
  stopwatch, tripod).
- **Lab home tiles**: flask, rack, beaker, burette, water bath, pendulum, ammeter, micrometer; the Study Tools tile is the
  Bunsen burner. Pendulum screen: the stopwatch with the live time on its screen. Stations: vernier and micrometer above
  their scale close-ups. Food tests: microscope on the drawing card.
- **Still drawn in code**: the swinging pendulum (the picture's string can't move), the magnified burette close-up and the
  vernier/micrometer scale close-ups (they must read exactly).

**Resistor:** redone 2026-11-19 with a plain body and no bands, so it fits every resistance the circuits use.

---

## Chemistry: titration (bench, end-point trainer, results)

### 1. Burette (`lab-burette.png`)
```
A tall, slim, empty glass burette standing perfectly upright, with a blue PTFE stopcock tap near the bottom and a narrow glass jet below it. Clear transparent borosilicate glass with crisp white highlights and faint blue edges so it reads on any background, completely plain glass with no graduation marks. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 2. Retort stand with boss and clamp (`lab-retort-stand.png`)
```
A metal retort stand: a heavy dark grey rectangular base, a tall polished steel rod, a black boss head and a burette clamp with rubber-lined jaws pointing to the right, holding nothing. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 3. Conical flask (`lab-conical-flask.png`)
```
An empty 250 cm³ conical flask (Erlenmeyer flask) with a narrow neck and wide flat base. Clear transparent borosilicate glass with crisp white highlights and faint blue edges so it reads on any background, completely plain glass with no markings. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 4. White tile (`lab-white-tile.png`)
```
A flat square white ceramic tile seen slightly from above, glossy surface with soft edges. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 5. Volumetric pipette and filler (`lab-pipette.png`)
```
An empty 25 cm³ glass volumetric pipette with its bulb in the middle, lying diagonally, with a green rubber pipette filler fitted to the top. Clear transparent glass with crisp white highlights and faint blue edges, no markings. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 6. Wash bottle (`lab-wash-bottle.png`)
```
A soft white plastic wash bottle of distilled water with a bent nozzle tube, half full of clear water. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 7. Beaker (`lab-beaker.png`)
```
An empty 250 cm³ glass beaker with a pouring spout. Clear transparent borosilicate glass with crisp white highlights and faint blue edges, completely plain glass with no markings. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

## Chemistry: qualitative analysis

### 8. Test tube (`lab-test-tube.png`)
```
A single empty glass test tube standing upright, with a rounded bottom and a slightly flared rim. Clear transparent glass with crisp white highlights and faint blue edges, no markings. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 9. Test-tube rack (`lab-test-tube-rack.png`)
```
A wooden test-tube rack with six round holes in a row, holding three empty clear glass test tubes. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Slight three-quarter view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 10. Dropper bottle (`lab-dropper-bottle.png`)
```
A small amber-brown glass reagent dropper bottle with a black rubber teat and glass dropper, and a plain blank white label with nothing written on it. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers. Square image.
```

## Heating and rates (planning, water bath)

### 11. Bunsen burner (`lab-bunsen-burner.png`)
```
A metal Bunsen burner with a round heavy base, a short rubber gas tube and a gentle blue flame with a pale inner cone. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 12. Tripod and gauze (`lab-tripod-gauze.png`)
```
A black metal tripod stand with three legs and a square wire gauze with a white ceramic centre resting flat on top. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Slight three-quarter view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 13. Thermometer (`lab-thermometer.png`)
```
A long glass laboratory thermometer standing upright with a thin red liquid column and a round bulb at the bottom, completely plain with no scale marks. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 14. Stopwatch (`lab-stopwatch.png`)
```
A digital stopwatch with a grey rubber body, two buttons on top and a blank grey LCD screen with no digits. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

## Physics

### 15. Pendulum (`lab-pendulum.png`)
```
A simple pendulum: a small polished steel bob hanging on a thin white thread from two small wooden blocks held in a clamp at the top of a short retort stand. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 16. Vernier calipers (`lab-vernier-calipers.png`)
```
Steel vernier calipers lying horizontally with the jaws slightly open, polished metal with plain scales that have tick marks but no numbers. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 17. Micrometer screw gauge (`lab-micrometer.png`)
```
A micrometer screw gauge with a blue C-shaped frame, a steel anvil and spindle, and a ridged silver thimble, plain sleeve with no numbers. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 18. Ammeter (`lab-ammeter.png`)
```
A school analogue meter in a black plastic case with a white curved dial, a red needle and two terminals (red and black), the dial completely blank with no numbers or letters. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Front view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 19. Dry cells in a holder (`lab-cells.png`)
```
Two cylindrical 1.5 V dry cells side by side in a black plastic battery holder with a red and a black wire, plain cells with no printing. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Slight three-quarter view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 20. Resistor on a board (`lab-resistor.png`)
```
A single carbon resistor with coloured bands mounted on a small white plastic base with two brass terminal screws. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Slight three-quarter view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

## Biology

### 21. Microscope (`lab-microscope.png`)
```
A school light microscope with a white and grey body, a rotating nosepiece with three objective lenses, a stage with clips, and a mirror underneath. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Slight three-quarter view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

### 22. Water bath (`lab-water-bath.png`)
```
A small electric laboratory water bath, white metal with a lid partly open showing clear water inside, and a round grey dial on the front with no numbers. Realistic 3D render of school laboratory equipment, clean and bright, soft studio lighting, accurate proportions, smooth surfaces, subtle reflections. Slight three-quarter view, centred, the whole object in frame. Isolated on a fully transparent background, no shadow, no table, no background, no text, no letters, no numbers, no labels. Square image.
```

---

## What stays drawn by the app (not generated)

The liquid in the burette, flask and test tubes, the burette scale and numbers, the meniscus, the pink colour fading at
the end point, precipitates forming, meter readings, the pendulum swing and the graph. These change while the student
works, or must be exactly right for the exam skill being practised.
