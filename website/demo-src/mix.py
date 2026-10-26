"""Mixes the demo video's soundtrack: voice lines, a music bed that ducks under the voice, and sound effects.

    python3 -I mix.py <voiceover.json> <soundtrack.json> <clips dir> <lang> <out.wav>

Reads <clips dir>/<lang>-<n>.wav (one per voice line) and <clips dir>/sound-<name>.wav (one per sound), all 44.1 kHz
mono 16-bit (voice.sh converts them). Writes one 44.1 kHz mono track exactly as long as the video, silences included.
Each voice line's own leading and trailing silence is trimmed so its first word lands on its "at" second; a line too
long for its slot (it would run into the next line) is reported.
"""

import array
import json
import sys
import wave

RATE = 44100


def read(path):
    w = wave.open(path)
    assert w.getframerate() == RATE and w.getnchannels() == 1 and w.getsampwidth() == 2, path
    return array.array("h", w.readframes(w.getnframes()))


def trim(clip):
    loud = [i for i, x in enumerate(clip) if abs(x) > 600] or [0, len(clip) - 1]
    return clip[max(0, loud[0] - RATE // 50) : loud[-1] + RATE // 10]


script_path, soundtrack_path, clips, lang, out_path = sys.argv[1:]
script = json.load(open(script_path, encoding="utf-8"))
soundtrack = json.load(open(soundtrack_path, encoding="utf-8"))
length = int(script.get("length", 30) * RATE)

# ---- voice
voice = [0.0] * length
lines = script["lines"]
for n, line in enumerate(lines, 1):
    clip = trim(read(f"{clips}/{lang}-{n}.wav"))
    at = int(line["at"] * RATE)
    limit = int(lines[n]["at"] * RATE) if n < len(lines) else length
    if at + len(clip) > limit:
        print(f"{lang} line {n} is {(at + len(clip) - limit) / RATE:.1f}s too long for its slot", file=sys.stderr)
    for i, x in enumerate(clip[: max(0, length - at)]):
        voice[at + i] = x

# ---- music: looped to the video's length, faded in and out, and turned down while someone is speaking
mix = list(voice)
bed = soundtrack.get("music")
if bed:
    music = read(f"{clips}/sound-{bed['sound']}.wav")
    # How much the voice is speaking, per 10 ms block, smoothed (quick to duck, slow to come back up).
    block = RATE // 100
    level, env = 0.0, []
    for b in range(0, length, block):
        speaking = max((abs(x) for x in voice[b : b + block]), default=0) > 800
        target = bed["duck"] if speaking else 1.0
        level += (target - level) * (0.35 if target < level else 0.04)
        env.append(level)
    fade_in, fade_out = int(bed["fadeIn"] * RATE), int(bed["fadeOut"] * RATE)
    for i in range(length):
        g = bed["gain"] * env[i // block]
        if i < fade_in:
            g *= i / fade_in
        if i > length - fade_out:
            g *= (length - i) / fade_out
        mix[i] += music[i % len(music)] * g

# ---- sound effects
for cue in soundtrack.get("cues", []):
    sfx = trim(read(f"{clips}/sound-{cue['sound']}.wav"))
    at = int(cue["at"] * RATE)
    for i, x in enumerate(sfx[: max(0, length - at)]):
        mix[at + i] += x * cue["gain"]

# ---- keep the peaks under full scale (scale the whole track down if anything would clip)
peak = max(abs(x) for x in mix) or 1
scale = min(1.0, 0.92 * 32767 / peak)
out = array.array("h", (int(x * scale) for x in mix))
w = wave.open(out_path, "wb")
w.setnchannels(1)
w.setsampwidth(2)
w.setframerate(RATE)
w.writeframes(out.tobytes())
