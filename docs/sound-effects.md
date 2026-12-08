# Sound effects

Every sound in BoshPlus goes through one engine, so the settings, the silent switch and the rules against noise work the
same everywhere.

| Part | File |
| --- | --- |
| Engine: settings, silent switch, cooldowns, burst limit, background, players | `src/sound/engine.ts` |
| Every sound: its file, its switch, its volume, its cooldown | `src/sound/registry.ts` |
| What happens in the app → which sound | `src/sound/events.ts` |
| What screens import: `playSound`, `playEvent`, `warmSounds` | `src/lib/sounds.ts` |
| Hooks: `useSound`, `useSheetSound`, `useSoundOnce` | `src/hooks/use-sound.ts` |
| Settings: `soundEffects`, `uiSounds`, `alertSounds`, `soundVolume` | `src/store/settings.ts` |
| Settings screen (switches, volume, previews) | `src/app/settings/voice.tsx` |
| Tests | `src/__tests__/sound-engine.test.tsx`, `src/__tests__/sounds.test.ts` |

## Where the sounds come from

- **The learning sounds** (`assets/sounds/*.wav`): the app's own, synthesised by `scripts/sounds/generate.py`. Nothing changed.
- **Interface, alert, reward and timer sounds** (`assets/sounds/soft/*.mp3`): the **"soft" pack of UI SFX**. That is the
  `uisfx` npm package, v0.4.0, which Clipwing's Real SFX skill uses. It was downloaded from the npm registry, and its
  checksum matched the registry's (`6ca836e5…8c42`).
  - **Licence:** the audio is dedicated to the public domain under **CC0 1.0** (`assets/sounds/soft/LICENSE-AUDIO.txt`),
    commercial use included, with no attribution required. It is still credited on the Voice & sounds screen.
  - **Files:** 25 of the pack's 78 cues, under their original names (`sounds/soft/<cue>.mp3` in the package). Together
    they take 196 KB, are 0.3 to 1.4 s long, and peak at about 0.4, as loud as the app's own sounds.
  - **Why soft:** the pack describes itself as "rounded felt, warm and reassuring". That matches the app's own study
    sounds ("soft and calm, rounded notes"), so the two sets sound like one app. Real SFX's video editor is not used.
  - **Another pack:** to try one (arcade, rubber, glass…), get `uisfx@0.4.0`, copy the same 25 file names from
    `sounds/<pack>/` over `assets/sounds/soft/`, and rebuild. Nothing else changes.

## The settings (Settings › Voice & sounds)

| Switch | Controls | Default |
| --- | --- | --- |
| Sound effects | Everything (the master switch, synced with the account as before) | On |
| Interface sounds | Group `ui`: taps, toggles, tabs, sheets, back, copy, send, timers | On |
| Alert sounds | Group `alert`: an alert, a reply or a cheer arriving while the app is open | On |
| Volume | Five steps (20 % to 100 %). Every sound is scaled by it, on top of the phone's volume | 100 % (as loud as before) |

The previews play one sound of each kind. A sound whose switch is off is dimmed. Changing the volume plays a soft tap at
the new level. The new switches and the volume are saved on the phone only.

## The rules (engine)

- **Silent switch (iPhone):** before an effect plays, the session is set to "quiet on silent". This is done once, not
  before every sound. Reading aloud and the microphone call `audioSessionChanged()` after they change the session, and
  the next effect sets it back.
- **Low latency:** each sound has one player, made on first use and then rewound and replayed. The 10 commonest are made
  2 s after launch (`PRELOAD`); the rest load the first time they are needed, so a budget Android phone does not start up
  making 37 players.
- **Cooldowns:** the same sound does not repeat within its cooldown: 60–90 ms for taps, 250 ms for sheets and back,
  1.2–1.5 s for errors and alerts.
- **Burst limit:** at most 3 sounds start within 250 ms.
- **Important sounds first:** for 0.7 s after a right or wrong answer, a result, a reward or an error, the small interface
  sounds stay quiet, so the sound that matters is heard clearly.
- **Background:** nothing starts while the app is in the background, and anything playing is paused when it goes there.
- **Failure:** no audio system (web, a simulator, a broken headset) means no sound, never an error.

## Which moment plays which sound

| | Event | Sound | Where |
| --- | --- | --- | --- |
| **A. Interactions** | `tab.change` | soft `press` | Bottom tab bar (only when the tab changes) |
| | `chip.on` / `chip.off` | soft `select` / `deselect` | Every kit `Chip` (filters, choices) |
| | `segment.change` | soft `select` | Every kit `Seg` (segmented tabs) |
| | `toggle.on` / `toggle.off` | soft `toggle-on` / `toggle-off` | Kit `Toggle` and every Settings switch row (`ToggleRow`) |
| | `answer.pick` | own `select` | Choosing a quiz or exam answer (as before) |
| | `clipboard.copy` | soft `copy` | Copy a reply (Ollie), room code, program, output, search answer |
| | `message.send` | soft `send` | Ask Ollie, post a forum question, send a forum reply |
| **B. Navigation** | `nav.back` | soft `back` | Kit `Hdr` back (54 screens), `BackHeader`, `FlowHeader`, forum `BackBar` |
| | `sheet.open` / `sheet.close` | soft `open` / `close` | Unit picker, tutor sheets, chat history, avatar picker, room sheet, report sheets, PDF sheet, scan intro, and a header's close button |
| **C. Success** | `answer.right`, `answer.combo` | own `correct`, `combo` | Quiz, practice, revise, trial, exam, code tasks, rooms (as before) |
| | `lesson.complete`, `result.*` | own `complete`, `perfect`, `tryAgain` | Lesson, quiz and paper results (as before) |
| | `action.saved` | soft `success` | Feedback sent (Rate the app) |
| | `task.check` | soft `check` | Choosing the answer that solved a forum question |
| **D. Errors** | `answer.wrong` | own `wrong` | As before |
| | `action.failed` | soft `error` | Ollie could not answer, a forum post or reply failed, feedback failed |
| | `action.warning` | soft `warning` | Before deleting a forum post or reply |
| | `content.locked` | soft `blocked` | Locked-lesson sheet, PDF Premium sheet, daily Ollie limit reached |
| | `item.deleted` | soft `delete` | A forum post or reply deleted |
| **E. Notifications** | `notification.arrive` | soft `notification` | A phone alert arriving while the app is open (no banner shows then) |
| | `message.receive` | soft `receive` | A cheer from someone in a study room |
| **F. Rewards** | `badge.earned` | soft `badge` | Study Lab badge |
| | `achievement.unlocked` | soft `achievement` | Study Lab rank up (rarer than a level) |
| | `chest.open` | soft `bonus` | Study Lab chest opened |
| | `xp.reward` | soft `reward` | Study Lab chest ready |
| | `streak.kept`, `level.up` | own `streak`, `levelUp` | As before (streak, goals, levels, Lab level) |
| **G. AI and timers** | `ollie.reply` | own `reply` | Ollie's answer arrived (as before) |
| | `mic.on` / `mic.off` | own `micOn` / `micOff` | Voice input (as before) |
| | `timer.start` | soft `start` | A study room's timer starts |
| | `timer.phase` | soft `checkpoint` | A break ends and the next focus block begins (a block ending plays `complete`, as before) |

### Left without a sound on purpose

- **Ordinary buttons and cards** (`Btn`, `KCard`): they already tap the phone (haptics). A sound on every press is what
  makes apps tiring. A screen can still play one with `playEvent`.
- **Loading and "Ollie is thinking":** no looping sounds. A loop would sit under reading aloud and is easy to leave
  running. Ollie's reply has its own arrival sound.
- **Error screens that appear by themselves** (offline on opening a screen): an error sound only follows something the
  student did.
- **Sounds while the phone reads aloud:** the session rules above keep reading aloud audible on silent, as before.

## Adding a sound

1. Copy the file into `assets/sounds/soft/` (or synthesise it in `scripts/sounds/generate.py`).
2. Add it to `CUES` in `src/sound/registry.ts`, with its group, volume and cooldown.
3. Give the moment a name in `src/sound/events.ts`, then call `playEvent('<name>')` where it happens.
4. Add a row to the table above.

## Not checked yet

- **Heard on a real phone:** the tests check the rules, the files and the settings. Whether the volumes feel right next
  to each other needs a listen on an iPhone and an Android phone.
- **Android silent mode:** iOS has a silent switch that the session respects. On Android, effects play on the media
  stream, which follows the media volume, not the ringer. Turning media volume down, or the switches in Settings,
  silences them.
