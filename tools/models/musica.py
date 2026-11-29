# An original soundtrack for the promo reel (the user: "le falta sonido"), made from scratch with plain sine waves and
# noise, so it is ours to use anywhere. Warm and hopeful: C - G - Am - F at 96 beats a minute, a soft pad from the
# start, a plucked arpeggio and a light beat after the first shot, a whoosh before each cut, a calm ending.
#   python tools/models/musica.py [seconds=27] [cuts=4,8.5,13,16.5,20.5] [out=tools/capture/musica-reel.wav]
import sys, wave, numpy as np

args = sys.argv[1:]
DUR = float(args[0]) if len(args) > 0 else 27.0
CUTS = [float(c) for c in (args[1] if len(args) > 1 else '4,8.5,13,16.5,20.5').split(',')]
OUT = args[2] if len(args) > 2 else 'tools/capture/musica-reel.wav'
SR = 44100
N = int(DUR * SR)
t = np.arange(N) / SR
L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(7)

BPM = 96; BEAT = 60 / BPM; BAR = 4 * BEAT
def hz(n): return 440.0 * 2 ** ((n - 69) / 12)          # MIDI note number to frequency
CHORDS = [[48, 55, 60, 64, 67], [43, 50, 59, 62, 67], [45, 52, 57, 60, 64], [41, 48, 57, 60, 65]]   # C G Am F
START = CUTS[0]                                          # the beat and the arpeggio come in with the second shot
END = DUR - 3.0                                          # and leave for the last seconds


def env(n, a, d):
    """Attack a seconds, then down to nothing over the rest (exponential, d = how fast)."""
    k = np.arange(n) / SR
    return np.minimum(1, k / max(a, 1e-4)) * np.exp(-k * d)


def add(sig, at, gain, pan=0.0):
    i = int(at * SR); j = min(N, i + len(sig))
    if i >= N or j <= i: return
    L[i:j] += sig[:j - i] * gain * (1 - pan) / 2 * 2 ** 0.5
    R[i:j] += sig[:j - i] * gain * (1 + pan) / 2 * 2 ** 0.5


# The pad: each chord for a bar, a few soft harmonics, slightly out of tune left and right, slow swells.
bar = 0
while bar * BAR < DUR:
    ch = CHORDS[bar % 4]; n = int(BAR * SR * 1.15); k = np.arange(n) / SR
    sw = np.minimum(1, k / 0.6) * np.minimum(1, np.maximum(0, (BAR * 1.15 - k) / 0.5))
    for side, det in ((-0.7, 0.997), (0.7, 1.003)):
        s = np.zeros(n)
        for note in ch:
            f = hz(note) * det
            s += np.sin(2 * np.pi * f * k) + 0.3 * np.sin(4 * np.pi * f * k) + 0.12 * np.sin(6 * np.pi * f * k)
        add(s * sw, bar * BAR, 0.035, side)
    # A low bass note under it.
    b = hz(ch[0] - 12); add(np.sin(2 * np.pi * b * k) * sw, bar * BAR, 0.16)
    bar += 1

# The plucked arpeggio: eighth notes up and down the chord, a bright decaying tone.
step = BEAT / 2; i = 0
while START + i * step < END:
    at = START + i * step; ch = CHORDS[int(at // BAR) % 4]
    order = [2, 3, 4, 3, 2, 3, 4, 3]
    f = hz(ch[order[i % 8]] + 12); n = int(0.9 * SR); k = np.arange(n) / SR
    s = (np.sin(2 * np.pi * f * k) + 0.4 * np.sin(4 * np.pi * f * k) * np.exp(-k * 9) + 0.15 * np.sin(6 * np.pi * f * k) * np.exp(-k * 14)) * env(n, 0.004, 5.5)
    add(s, at, 0.09, 0.35 if i % 2 else -0.35)
    i += 1

# The beat: a soft kick on every beat, a light clap on 2 and 4, a ticking hat on the off-beats.
i = 0
while START + i * BEAT < END:
    at = START + i * BEAT
    n = int(0.35 * SR); k = np.arange(n) / SR
    f = 50 + 70 * np.exp(-k * 30); kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 9)
    add(kick, at, 0.5)
    if i % 2 == 1:
        n = int(0.25 * SR); nz = rng.standard_normal(n); nz = nz - np.convolve(nz, np.ones(8) / 8, 'same')   # brighter noise
        add(nz * env(n, 0.001, 22), at, 0.12)
    n = int(0.08 * SR); nz = rng.standard_normal(n); nz = nz - np.convolve(nz, np.ones(3) / 3, 'same')
    add(nz * env(n, 0.001, 60), at + BEAT / 2, 0.05, 0.3)
    i += 1

# A whoosh into each cut: noise that rises and brightens, then a soft hit on the cut.
for c in CUTS:
    n = int(1.1 * SR); k = np.arange(n) / SR; nz = rng.standard_normal(n)
    sm = np.convolve(nz, np.ones(40) / 40, 'same'); br = nz - np.convolve(nz, np.ones(4) / 4, 'same')
    mix = k / k[-1]
    s = (sm * (1 - mix) * 3 + br * mix) * (mix ** 2.2)
    add(s, c - 1.1, 0.10, 0.0)
    n = int(1.2 * SR); k = np.arange(n) / SR
    add(np.sin(2 * np.pi * 55 * k) * env(n, 0.003, 4.5), c, 0.25)

# The ending: one last chord ringing out.
n = int(3.0 * SR); k = np.arange(n) / SR; s = np.zeros(n)
for note in CHORDS[0] + [72]:
    f = hz(note + 12); s += (np.sin(2 * np.pi * f * k) + 0.3 * np.sin(4 * np.pi * f * k)) * env(n, 0.005, 1.4)
add(s, END, 0.05)

# Fade in and out, then to 16-bit stereo at -1 dB.
fade = np.minimum(1, t / 0.4) * np.minimum(1, (DUR - t) / 1.5)
L *= fade; R *= fade
peak = max(np.abs(L).max(), np.abs(R).max()) or 1
st = (np.stack([L, R], 1) / peak * 0.89 * 32767).astype('<i2')
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(st.tobytes())
print('Música:', OUT, DUR, 's')
