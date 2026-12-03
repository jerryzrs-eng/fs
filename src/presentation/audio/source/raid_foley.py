"""Original mono PCM foley for the surface ramp and its steel gate."""
import math
import random
import struct
import wave
from pathlib import Path

RATE = 24_000
DEST = Path(__file__).resolve().parents[4] / "public/assets/audio"


def resonator(t, frequency, decay):
    return math.sin(math.tau * frequency * t) * math.exp(-t / decay)


def metal(t, noise):
    return (0.56 * resonator(t, 82, 0.17) + 0.25 * resonator(t, 381, 0.13)
            + 0.18 * resonator(t, 997, 0.08) + 0.24 * noise * math.exp(-t / 0.025))


def footsteps(t, noise):
    # Four heavy steps on the descending ramp with increasing proximity.
    sample = 0
    for arrival, level in [(0, 0.25), (0.22, 0.39), (0.5, 0.57), (0.71, 0.72)]:
        elapsed = t - arrival
        if elapsed >= 0:
            sample += level * (resonator(elapsed, 66, 0.08)
                               + 0.52 * noise * math.exp(-elapsed / 0.075))
    return sample


def collapse(t, noise):
    result = 0.45 * metal(t, noise)
    for onset, pitch in [(0.08, 132), (0.19, 96), (0.31, 54)]:
        elapsed = t - onset
        if elapsed >= 0:
            result += 0.48 * resonator(elapsed, pitch, 0.14)
            result += 0.27 * noise * math.exp(-elapsed / 0.11)
    return result


def repair(t, noise):
    # Rising actuator, then two latch clicks.
    motor = math.sin(math.tau * (95 * t + 54 * t * t)) + 0.22 * math.sin(math.tau * 303 * t)
    result = 0.27 * motor * max(0, min(t * 18, 1, (0.5 - t) * 15))
    for onset in (0.5, 0.62):
        if t >= onset:
            result += 0.42 * metal(t - onset, noise)
    return result


def render(name, seconds, sound):
    random_source = random.Random(name)
    buffer = bytearray()
    last_noise = 0
    for i in range(round(seconds * RATE)):
        t = i / RATE
        last_noise = 0.54 * last_noise + 0.46 * random_source.uniform(-1, 1)
        fade = max(0, min(1, t * 450, (seconds - t) * 42))
        value = 0.7 * math.tanh(sound(t, last_noise)) * fade
        buffer.extend(struct.pack("<h", round(32767 * value)))
    with wave.open(str(DEST / (name + ".wav")), "wb") as out:
        out.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        out.writeframes(buffer)


if __name__ == "__main__":
    render("raid-approach", 1.05, footsteps)
    render("gate-impact", 0.58, metal)
    render("gate-breach", 0.98, collapse)
    render("gate-repair", 0.94, repair)
