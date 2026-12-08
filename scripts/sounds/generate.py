"""Synthesises the app's short sound effects into assets/sounds/*.wav (44.1 kHz, 16-bit, mono).

Run from the repo root (needs numpy):  python3 scripts/sounds/generate.py

Every sound is made from scratch, so there are no samples to license. The style is soft and calm, meant for studying:
rounded notes (almost pure tones with a slow, smooth attack and a gentle fade, not struck bells), a mid-low register,
the top of the spectrum rolled off, a little warm room, and modest loudness. Edit the notes below and run it again to
change a sound; src/lib/sounds.ts plays whatever is in assets/sounds.

  select    a tiny soft tap when an answer is chosen
  correct   two gentle rising notes
  wrong     two low, soft falling notes (a wrong answer should never feel like a punishment)
  complete  a calm rising arpeggio that settles on a warm chord (lesson, quiz or practice finished)
  levelUp   a slower, fuller rise that opens into a held chord with a faint shimmer (level up)
  reply     two soft notes, like a quiet "pop", when Professor Ollie's answer arrives
  micOn     a quick, dry, rising blip as the microphone starts (short, so it does not ring into the recording)
  micOff    the same blip falling, as the microphone stops
  streak    a soft rising swell and a warm chord when the day's streak is kept or extended
  combo     three quick, light rising notes for a run of right answers in a quiz (3, 5, 10 ... in a row)
  perfect   the finishing chime opened up with a brighter top and a little sparkle (every answer right)
  tryAgain  a quiz finished under half marks: two soft falling notes that settle on a calm, warm chord, kind not sad
"""
import os
import wave

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sounds')
rng = np.random.default_rng(7)

# Note frequencies in Hz (equal temperament, A4 = 440).
N = {name: 440.0 * 2 ** ((midi - 69) / 12) for name, midi in {
    'D4': 62, 'F4': 65, 'G4': 67, 'A4': 69, 'C5': 72, 'E5': 76, 'G5': 79, 'A5': 81, 'C6': 84, 'E6': 88, 'G6': 91,
}.items()}


def warm(freq, dur, decay, amp=1.0, attack=0.02, partials=((1.0, 1.0), (2.0, 0.10), (3.0, 0.025))):
    """One soft, rounded note: nearly a pure tone, a smooth (raised-cosine) attack and a gentle exponential fade.

    A second copy a fraction of a percent sharp is mixed in quietly: the slow beating between them is what makes a
    plain sine sound warm instead of like a test tone.
    """
    x = np.arange(int(SR * dur)) / SR
    rise = np.where(x < attack, 0.5 * (1 - np.cos(np.pi * np.minimum(x, attack) / attack)), 1.0)
    y = np.zeros_like(x)
    for i, (ratio, level) in enumerate(partials):
        y += level * np.sin(2 * np.pi * freq * ratio * x) * np.exp(-x / (decay / (1 + 0.8 * i)))
    y += 0.3 * np.sin(2 * np.pi * freq * 1.0035 * x) * np.exp(-x / decay)
    return amp * y * rise


def mix(length, parts):
    """Lays (start_seconds, signal) pieces into one buffer of `length` seconds."""
    buf = np.zeros(int(SR * length))
    for start, sig in parts:
        i = int(SR * start)
        buf[i:i + len(sig)] += sig[: len(buf) - i]
    return buf


def lowpass(sig, cutoff):
    """Rolls off everything above `cutoff` Hz (a smooth 2nd-order slope, zero phase), which takes the edge off a sound."""
    n = 1 << (2 * len(sig)).bit_length()
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(np.fft.rfft(sig, n) / np.sqrt(1 + (f / cutoff) ** 4), n)[: len(sig)]


def reverb(dry, wet=0.16, tail=0.35):
    """A small warm room: the dry sound convolved with a short, dark burst of decaying noise, mixed in quietly."""
    x = np.arange(int(SR * tail)) / SR
    ir = lowpass(rng.standard_normal(len(x)), 2500) * np.exp(-x / 0.1)
    n = 1 << (len(dry) + len(ir)).bit_length()
    out = np.fft.irfft(np.fft.rfft(dry, n) * np.fft.rfft(ir, n), n)[: len(dry)]
    out *= np.max(np.abs(dry)) / (np.max(np.abs(out)) + 1e-9)
    return dry * (1 - wet) + out * wet


def finish(sig, peak=0.5, cutoff=2400):
    """Softens the top end, trims silence, fades the end so it cannot click, and sets the loudness."""
    sig = lowpass(sig, cutoff)
    loud = np.where(np.abs(sig) > 0.03 * np.max(np.abs(sig)))[0]
    sig = sig[: loud[-1] + int(SR * 0.02)]
    fade = int(SR * 0.012)
    sig[-fade:] *= np.linspace(1, 0, fade)
    return sig * (peak / np.max(np.abs(sig)))


def save(name, sig):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{name}.wav')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(sig, -1, 1) * 32767).astype('<i2').tobytes())
    print(f'{name:9} {len(sig) / SR:4.2f}s  {os.path.getsize(path) // 1024:3d} KB')


def tick():
    x = np.arange(int(SR * 0.11)) / SR
    freq = 300 + 90 * np.exp(-x / 0.02)  # a small, quick drop in pitch gives a soft "tap"
    rise = np.minimum(1.0, x / 0.006)
    return finish(np.sin(2 * np.pi * np.cumsum(freq) / SR) * rise * np.exp(-x / 0.03), peak=0.28, cutoff=1400)


def correct():
    parts = [(0.0, warm(N['C5'], 1.0, 0.22)), (0.11, warm(N['G5'], 1.6, 0.34))]
    return finish(reverb(mix(1.8, parts), wet=0.15, tail=0.4), peak=0.42, cutoff=2200)


def wrong():
    parts = [(0.0, warm(N['G4'], 0.8, 0.2, attack=0.03)), (0.14, warm(N['D4'], 1.4, 0.3, attack=0.03))]
    return finish(reverb(mix(1.6, parts), wet=0.1, tail=0.3), peak=0.32, cutoff=1100)


def complete():
    parts = [(0.13 * i, warm(N[n], 0.7, 0.2, amp=0.8)) for i, n in enumerate(('C5', 'E5', 'G5'))]
    parts += [(0.42, warm(N[n], 2.4, 0.55, amp=0.55, attack=0.03)) for n in ('C5', 'G5', 'C6')]
    parts += [(0.42, warm(N['E5'], 2.4, 0.55, amp=0.4, attack=0.03))]
    return finish(reverb(mix(3.0, parts), wet=0.2, tail=0.5), peak=0.48, cutoff=2400)


def level_up():
    run = ('C5', 'E5', 'G5', 'C6')
    parts = [(0.11 * i, warm(N[n], 0.8, 0.22, amp=0.8)) for i, n in enumerate(run)]
    parts += [(0.55, warm(N[n], 3.4, 0.8, amp=0.5, attack=0.04)) for n in ('G4', 'C5', 'E5', 'G5')]
    parts += [(0.55, warm(N['C6'], 3.4, 0.8, amp=0.4, attack=0.04))]
    # A faint, high shimmer that fades away: the only bright part, kept quiet.
    parts += [(0.8 + 0.14 * i, warm(N[n], 1.4, 0.3, amp=0.1)) for i, n in enumerate(('E6', 'G6', 'E6'))]
    return finish(reverb(mix(4.2, parts), wet=0.22, tail=0.6), peak=0.52, cutoff=3000)


def reply():
    parts = [(0.0, warm(N['A4'], 0.5, 0.1, attack=0.012)), (0.07, warm(N['E5'], 0.9, 0.17, attack=0.012))]
    return finish(reverb(mix(1.0, parts), wet=0.12, tail=0.25), peak=0.3, cutoff=1800)


def blip(freq_a, freq_b, dur=0.17, peak=0.28):
    """Two short, dry, rounded notes (no ring, no reverb): a quick soft up or down chirp for the microphone."""
    half = dur / 2
    parts = []
    for i, f in enumerate((freq_a, freq_b)):
        x = np.arange(int(SR * half * 1.8)) / SR  # long enough for the note to die away fully
        rise = np.minimum(1.0, x / 0.01)
        env = rise * np.exp(-x / 0.045)
        parts.append((i * half * 0.9, 0.9 * np.sin(2 * np.pi * f * x) * env + 0.2 * np.sin(2 * np.pi * 2 * f * x) * env))
    return finish(mix(dur + 0.2, parts), peak=peak, cutoff=1500)


def mic_on():
    return blip(N['G4'], N['C5'])


def mic_off():
    return blip(N['C5'], N['G4'])


def streak():
    # A soft swell of dark noise whose brightness rises a little, then a warm chord that settles under it.
    n = int(SR * 0.45)
    x = np.arange(n) / SR
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    for i in range(1, n):
        a = 0.01 + 0.12 * (i / n) ** 2  # the cutoff climbs from very dark to gently open
        out[i] = out[i - 1] + a * (noise[i] - out[i - 1])
    swell = out * np.sin(np.pi / 2 * np.minimum(1, x / 0.4)) ** 2 * np.exp(-((np.maximum(x, 0.4) - 0.4) / 0.08) ** 2)
    swell /= np.max(np.abs(swell)) + 1e-9
    parts = [(0.0, 0.35 * swell)]
    parts += [(0.38, warm(N[nm], 2.0, 0.5, amp=0.55, attack=0.04)) for nm in ('A4', 'E5')]
    parts += [(0.42, warm(N['A5'], 1.6, 0.4, amp=0.4, attack=0.04))]
    return finish(reverb(mix(2.6, parts), wet=0.2, tail=0.5), peak=0.45, cutoff=2400)


def combo():
    parts = [(0.07 * i, warm(N[n], 0.6, 0.14 + 0.05 * i, amp=0.75, attack=0.012)) for i, n in enumerate(('E5', 'G5', 'C6'))]
    return finish(reverb(mix(1.2, parts), wet=0.14, tail=0.35), peak=0.38, cutoff=2800)


def perfect():
    run = ('C5', 'E5', 'G5', 'C6')
    parts = [(0.1 * i, warm(N[n], 0.7, 0.2, amp=0.8)) for i, n in enumerate(run)]
    parts += [(0.45, warm(N[n], 2.8, 0.65, amp=0.5, attack=0.03)) for n in ('C5', 'E5', 'G5', 'C6')]
    parts += [(0.62 + 0.09 * i, warm(N[n], 1.0, 0.22, amp=0.14)) for i, n in enumerate(('G6', 'E6', 'G6', 'C6'))]
    return finish(reverb(mix(3.6, parts), wet=0.22, tail=0.55), peak=0.5, cutoff=3200)


def try_again():
    parts = [(0.0, warm(N['C5'], 0.8, 0.2, attack=0.03)), (0.16, warm(N['A4'], 0.9, 0.24, attack=0.03))]
    parts += [(0.4, warm(N[n], 2.2, 0.5, amp=0.5, attack=0.05)) for n in ('F4', 'A4', 'C5')]
    return finish(reverb(mix(2.6, parts), wet=0.16, tail=0.4), peak=0.34, cutoff=1400)


if __name__ == '__main__':
    for name, make in [('select', tick), ('correct', correct), ('wrong', wrong), ('complete', complete), ('levelUp', level_up), ('reply', reply), ('micOn', mic_on), ('micOff', mic_off), ('streak', streak), ('combo', combo), ('perfect', perfect), ('tryAgain', try_again)]:
        save(name, make())
