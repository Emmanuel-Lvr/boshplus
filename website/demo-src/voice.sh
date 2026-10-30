#!/bin/bash
# Speaks voiceover-<lang>.json, mixes the lines with the music and sound effects of soundtrack.json (mix.py) into one
# track as long as the video (voice/<lang>.m4a, silences included) and lays it onto public/video/demo-<lang>.mp4.
#   ./voice.sh en fr
# "engine": "elevenlabs" uses ElevenLabs ("model", "voice" = voice ID; needs ELEVENLABS_API_KEY), "engine": "gemini"
# uses Google's Gemini text-to-speech ("model", "voice"; needs GEMINI_API_KEY); both keys are read from the environment
# or the repo's .env.local. "engine": "say" uses a macOS voice ("voice", "rate").
# To use a real recording for a line, give it "recording": "voice/my-take.m4a" (any audio file); it replaces both.
set -e
cd "$(dirname "$0")"
mkdir -p voice
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
swiftc -O voice.swift -o "$WORK/voice" 2>/dev/null

# `say` now and then hangs after it has started writing; give it 20 s, and try up to three times.
speak_say() {
  for _ in 1 2 3; do
    say -v "$1" -r "$2" --file-format=WAVE --data-format=LEI16@22050 -o "$3.say.wav" "$4" </dev/null &
    local pid=$! waited=0
    while kill -0 "$pid" 2>/dev/null && [ "$waited" -lt 40 ]; do sleep 0.5; waited=$((waited + 1)); done
    if kill -0 "$pid" 2>/dev/null; then kill "$pid"; wait "$pid" 2>/dev/null || true; continue; fi
    wait "$pid" && afconvert -f WAVE -d LEI16@44100 -c 1 "$3.say.wav" "$3" </dev/null && return 0
  done
  echo "say failed: $4" >&2
  return 1
}

# Only the line itself is sent: these models read any instruction in the text aloud and take no system prompt,
# so the voice sets the tone. The answer is a WAV file or raw 24 kHz PCM, depending on the model.
speak_gemini() {
  local model=$1 voice=$2 out=$3 text=$4
  if [ -z "$GEMINI_API_KEY" ]; then
    GEMINI_API_KEY=$(grep -E '^GEMINI_API_KEY=' ../../.env.local 2>/dev/null | head -1 | cut -d= -f2- | tr -d "\"' \r")
  fi
  [ -n "$GEMINI_API_KEY" ] || { echo "GEMINI_API_KEY is not set" >&2; return 1; }
  python3 -I -c '
import json, sys
print(json.dumps({"contents": [{"parts": [{"text": sys.argv[2]}]}], "generationConfig": {"responseModalities": ["AUDIO"],
  "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": sys.argv[1]}}}}}))' "$voice" "$text" >"$WORK/request.json"
  # The free tier allows a few requests a minute: on 429 (too many requests), wait and try again.
  for _ in 1 2 3 4 5 6; do
    local status
    status=$(curl -s --max-time 120 -w '%{http_code}' "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent" \
      -H @<(printf 'x-goog-api-key: %s\nContent-Type: application/json\n' "$GEMINI_API_KEY") \
      -d @"$WORK/request.json" -o "$WORK/response.json") || status=000
    if [ "$status" = 429 ]; then
      sleep 25
      continue
    fi
    if [ "$status" = 200 ]; then
      python3 -I -c '
import base64, json, sys, wave
data = json.load(open(sys.argv[1]))["candidates"][0]["content"]["parts"][0]["inlineData"]
raw = base64.b64decode(data["data"])
if raw[:4] == b"RIFF":
    open(sys.argv[2], "wb").write(raw)
else:
    w = wave.open(sys.argv[2], "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(raw)
' "$WORK/response.json" "$WORK/raw.wav" && afconvert -f WAVE -d LEI16@44100 -c 1 "$WORK/raw.wav" "$out" </dev/null && return 0
    fi
    sleep 2
  done
  echo "Gemini text-to-speech failed: $text" >&2
  return 1
}

# ElevenLabs: "voice" is a voice ID (from the voice's page in ElevenLabs), "model" e.g. eleven_multilingual_v2, which
# also speaks French. The key needs the Text to Speech permission.
speak_elevenlabs() {
  local model=$1 voice=$2 out=$3 text=$4
  if [ -z "$ELEVENLABS_API_KEY" ]; then
    ELEVENLABS_API_KEY=$(grep -E '^ELEVENLABS_API_KEY=' ../../.env.local 2>/dev/null | head -1 | cut -d= -f2- | tr -d "\"' \r")
  fi
  [ -n "$ELEVENLABS_API_KEY" ] || { echo "ELEVENLABS_API_KEY is not set" >&2; return 1; }
  python3 -I -c 'import json, sys; print(json.dumps({"text": sys.argv[2], "model_id": sys.argv[1]}))' "$model" "$text" >"$WORK/request.json"
  for _ in 1 2 3 4 5 6; do
    local status
    status=$(curl -s --max-time 120 -w '%{http_code}' "https://api.elevenlabs.io/v1/text-to-speech/$voice?output_format=mp3_44100_128" \
      -H @<(printf 'xi-api-key: %s\nContent-Type: application/json\n' "$ELEVENLABS_API_KEY") \
      -d @"$WORK/request.json" -o "$WORK/response.mp3") || status=000
    if [ "$status" = 429 ]; then
      sleep 20
      continue
    fi
    if [ "$status" = 200 ]; then
      afconvert -f WAVE -d LEI16@44100 -c 1 "$WORK/response.mp3" "$out" </dev/null && return 0
    else
      echo "ElevenLabs answered $status: $(head -c 400 "$WORK/response.mp3")" >&2
      return 1
    fi
  done
  echo "ElevenLabs text-to-speech failed: $text" >&2
  return 1
}

# The music bed and sound effects in soundtrack.json. Each is generated with ElevenLabs only when sound/<name>.mp3 is
# missing (delete a file to make a new one), so re-running this costs nothing for them.
mkdir -p sound
while IFS=$'\x1f' read -r name seconds loop prompt; do
  if [ ! -f "sound/$name.mp3" ]; then
    [ -n "$ELEVENLABS_API_KEY" ] || ELEVENLABS_API_KEY=$(grep -E '^ELEVENLABS_API_KEY=' ../../.env.local 2>/dev/null | head -1 | cut -d= -f2- | tr -d "\"' \r")
    python3 -I -c 'import json, sys; print(json.dumps({"text": sys.argv[1], "duration_seconds": float(sys.argv[2]), "loop": sys.argv[3] == "True", "prompt_influence": 0.5, "model_id": "eleven_text_to_sound_v2"}))' \
      "$prompt" "$seconds" "$loop" >"$WORK/sound.json"
    status=$(curl -s --max-time 180 -w '%{http_code}' "https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128" \
      -H @<(printf 'xi-api-key: %s\nContent-Type: application/json\n' "$ELEVENLABS_API_KEY") -d @"$WORK/sound.json" -o "$WORK/sound.mp3") || status=000
    [ "$status" = 200 ] || { echo "ElevenLabs sound \"$name\" failed ($status): $(head -c 300 "$WORK/sound.mp3")" >&2; exit 1; }
    mv "$WORK/sound.mp3" "sound/$name.mp3"
  fi
  afconvert -f WAVE -d LEI16@44100 -c 1 "sound/$name.mp3" "$WORK/sound-$name.wav" </dev/null
done < <(python3 -I -c '
import json
for name, s in json.load(open("soundtrack.json", encoding="utf-8"))["sounds"].items():
    print(name, s["seconds"], s.get("loop", False), s["prompt"], sep="\x1f")
')

for lang in "$@"; do
  n=0
  while IFS=$'\x1f' read -r engine model voice rate recording text; do
    n=$((n + 1))
    # Spoken lines are kept in .tts-cache (not committed), keyed by engine, model, voice and text, so a re-run only
    # pays for lines that changed.
    cached=".tts-cache/$(printf '%s|%s|%s|%s|%s' "$engine" "$model" "$voice" "$rate" "$text" | shasum | cut -c1-16).wav"
    if [ -n "$recording" ]; then
      afconvert -f WAVE -d LEI16@44100 -c 1 "$recording" "$WORK/$lang-$n.wav" </dev/null
    elif [ -f "$cached" ]; then
      cp "$cached" "$WORK/$lang-$n.wav"
    elif [ "$engine" = gemini ]; then
      speak_gemini "$model" "$voice" "$WORK/$lang-$n.wav" "$text"
    elif [ "$engine" = elevenlabs ]; then
      speak_elevenlabs "$model" "$voice" "$WORK/$lang-$n.wav" "$text"
    else
      speak_say "$voice" "$rate" "$WORK/$lang-$n.wav" "$text"
    fi
    if [ -z "$recording" ] && [ ! -f "$cached" ]; then mkdir -p .tts-cache && cp "$WORK/$lang-$n.wav" "$cached"; fi
  done < <(python3 -I -c '
import json, sys
s = json.load(open(sys.argv[1], encoding="utf-8"))
for line in s["lines"]:
    print(s.get("engine", "say"), s.get("model", ""), s["voice"], s.get("rate", 175), line.get("recording", ""), line["text"], sep="\x1f")
' "voiceover-$lang.json")

  python3 -I mix.py "voiceover-$lang.json" soundtrack.json "$WORK" "$lang" "$WORK/$lang.wav"
  afconvert -f m4af -d aac -b 96000 "$WORK/$lang.wav" "voice/$lang.m4a" </dev/null
  "$WORK/voice" "../public/video/demo-$lang.mp4" "voice/$lang.m4a" "../public/video/demo-$lang.mp4"
done
