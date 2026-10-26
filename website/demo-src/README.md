# The demo video

`public/video/demo-{en,fr}.mp4` (and the `.jpg` posters) are built from simulator recordings of the app:

1. Record in the iOS Simulator: `xcrun simctl io <device> recordVideo --codec=h264 take1.mp4` (stop with Ctrl-C).
   Use a test student, a 9:41 status bar (`xcrun simctl status_bar <device> override --time 9:41 …`) and hide
   Expo's floating tools button. The recordings are not committed (too big).
2. Pick the shots in `segments-en.json` / `segments-fr.json` (file, start, duration, caption).
3. Render (macOS, no extra tools): `swiftc -O compose.swift -o /tmp/compose && BITRATE=1200000 /tmp/compose segments-en.json ../public/video/demo-en.mp4`
4. Make the poster from a frame about 3.5 s in, saved as `../public/video/demo-en.jpg`.
5. Soundtrack: write the narration in `voiceover-en.json` / `voiceover-fr.json` (`at` = second the line starts; keep each
   line inside its shot) and the music and sound effects in `soundtrack.json` (`cues`: second, sound, volume), then run
   `./voice.sh en fr`. It speaks the lines (`"engine"`: `elevenlabs` with a voice ID, `gemini`, or macOS `say`; keys
   `ELEVENLABS_API_KEY` / `GEMINI_API_KEY` from the repo's `.env.local`), mixes them with the music (turned down while
   the voice speaks) and the effects in `mix.py`, and lays the one 30 s track onto the rendered video without
   re-encoding the picture. It warns if a line is too long for its shot. Music and effects are generated with
   ElevenLabs only when `sound/<name>.mp3` is missing (delete one to make a new one); spoken lines are cached in
   `.tts-cache/`, so re-runs only pay for changed text. Run it again after every re-render in step 3 (that render
   has no sound). For a real voice, record a line and give it `"recording": "voice/my-take.m4a"`. The site plays the
   video muted; the speaker button turns the sound on.
