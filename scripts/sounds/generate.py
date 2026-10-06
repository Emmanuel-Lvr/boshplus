"""Synthesises the app's short sound effects into assets/sounds/*.wav (44.1 kHz, 16-bit, mono).

Run from the repo root (needs numpy):  python3 scripts/sounds/generate.py

Every sound is made from scratch with additive synthesis (bell-like notes whose upper partials die away faster than the
fundamental) and a little room reverb, so there are no samples to license. Edit the notes below and run it again to
change a sound; src/lib/sounds.ts plays whatever is in assets/sounds.

  select    a tiny soft tick when an answer is chosen
  correct   two rising notes, bright
  wrong     two gentle falling notes (soft on purpose: a wrong answer should not feel like a punishment)
  complete  a short rising arpeggio that lands on a chord (lesson, quiz or practice finished)
  levelUp   a faster run, a held chord and a sparkle (level up)
"""
import os
import wave

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sounds')
rng = np.random.default_rng(7)

# Note frequencies in Hz (equal temperament, A4 = 440).
N = {name: 440.0 * 2 ** ((midi - 69) / 12) for name, midi in {
    'C4': 60, 'E4': 64, 'C5': 72, 'E5': 76, 'G5': 79, 'C6': 84, 'E6': 88, 'G6': 91, 'C7': 96, 'E7': 100, 'G7': 103,
}.items()}


def bell(freq, dur, decay, amp=1.0, partials=((1.0, 1.0), (2.0, 0.32), (3.0, 0.12), (4.2, 0.05))):
    """One struck-bell note: a quick attack, then each partial fades faster the higher it is."""
    x = np.arange(int(SR * dur)) / SR
    attack = np.minimum(1.0, x / 0.004)
    y = np.zeros_like(x)
    for i, (ratio, level) in enumerate(partials):
        y += level * np.sin(2 * np.pi * freq * ratio * x) * np.exp(-x / (decay / (1 + 0.6 * i)))
    return amp * y * attack


def mix(length, parts):
    """Lays (start_seconds, signal) pieces into one buffer of `length` seconds."""
    buf = np.zeros(int(SR * length))
    for start, sig in parts:
        i = int(SR * start)
        buf[i:i + len(sig)] += sig[: len(buf) - i]
    return buf


def reverb(dry, wet=0.16, tail=0.35):
    """A small room: the dry sound convolved with a short burst of decaying noise, mixed in quietly."""
    x = np.arange(int(SR * tail)) / SR
    ir = rng.standard_normal(len(x)) * np.exp(-x / 0.09)
    n = 1 << (len(dry) + len(ir)).bit_length()
    out = np.fft.irfft(np.fft.rfft(dry, n) * np.fft.rfft(ir, n), n)[: len(dry)]
    out *= np.max(np.abs(dry)) / (np.max(np.abs(out)) + 1e-9)
    return dry * (1 - wet) + out * wet


def finish(sig, peak=0.8):
    """Trims silence, fades the end so it cannot click, and sets the loudness."""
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
    x = np.arange(int(SR * 0.09)) / SR
    freq = 600 + 300 * np.exp(-x / 0.012)  # a quick drop in pitch gives the soft "pop"
    return finish(0.6 * np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-x / 0.02), peak=0.45)


def correct():
    return finish(reverb(mix(2.0, [(0.0, bell(N['C6'], 1.2, 0.18)), (0.085, bell(N['G6'], 1.8, 0.28))])), peak=0.7)


def wrong():
    soft = ((1.0, 1.0), (2.0, 0.25), (3.0, 0.06))
    return finish(reverb(mix(2.0, [(0.0, bell(N['E4'], 1.0, 0.18, partials=soft)), (0.12, bell(N['C4'], 1.8, 0.30, partials=soft))]), wet=0.1), peak=0.65)


def complete():
    notes = [(0.0, 'C5'), (0.09, 'E5'), (0.18, 'G5')]
    parts = [(t, bell(N[n], 0.5, 0.2)) for t, n in notes]
    parts += [(0.27, bell(N[n], 3.0, 0.45, amp=0.8)) for n in ('C6', 'E6', 'G6')]
    return finish(reverb(mix(3.5, parts), wet=0.2, tail=0.5), peak=0.75)


def level_up():
    run = ['C5', 'E5', 'G5', 'C6', 'E6', 'G6']
    parts = [(0.075 * i, bell(N[n], 0.5, 0.18, amp=0.8)) for i, n in enumerate(run)]
    parts += [(0.5, bell(N[n], 4.0, 0.7, amp=0.7)) for n in ('C6', 'E6', 'G6', 'C7')]
    parts += [(0.62 + 0.08 * i, bell(N[n], 1.2, 0.15, amp=0.35)) for i, n in enumerate(['E7', 'G7', 'C7', 'E7'])]
    return finish(reverb(mix(4.8, parts), wet=0.22, tail=0.6), peak=0.75)


if __name__ == '__main__':
    for name, make in [('select', tick), ('correct', correct), ('wrong', wrong), ('complete', complete), ('levelUp', level_up)]:
        save(name, make())
