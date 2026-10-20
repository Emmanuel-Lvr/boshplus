# The demo video

`public/video/demo-{en,fr}.mp4` (and the `.jpg` posters) are built from simulator recordings of the app:

1. Record in the iOS Simulator: `xcrun simctl io <device> recordVideo --codec=h264 take1.mp4` (stop with Ctrl-C).
   Use a test student, a 9:41 status bar (`xcrun simctl status_bar <device> override --time 9:41 …`) and hide
   Expo's floating tools button. The recordings are not committed (too big).
2. Pick the shots in `segments-en.json` / `segments-fr.json` (file, start, duration, caption).
3. Render (macOS, no extra tools): `swiftc -O compose.swift -o /tmp/compose && BITRATE=1200000 /tmp/compose segments-en.json ../public/video/demo-en.mp4`
4. Make the poster from a frame about 3.5 s in, saved as `../public/video/demo-en.jpg`.
