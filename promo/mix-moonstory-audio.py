# Builds the soundtrack of the release story on Moonlight (?promo=moonstory): the music
# (promo/montage-moonlight.ogg), Sonia, and the data-transfer bleeps. No other game sounds.
#   python promo/mix-moonstory-audio.py [folder]    (folder under promo/out, default "moonstory")
# writes promo/out/moonstory-audio.wav.
# Sonia: her two promo lines (promo/release-voice, edge-tts, en-GB-SoniaNeural), matched to the
# loudness of the game's lines, and the game's own lines where the game called them (render logs).
# The bleeps: the game synthesises them live (audio.js, HackChirpSoundManager), so the render logs
# when they start and stop (release-scenes.js) and they are synthesised here the same way: square
# waves through a high-pass, random log-uniform pitches, irregular gaps with occasional clusters.
# The music is never turned down (game music: no ducking, no quietening).
import glob, json, os, subprocess, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'out')
FOLDER = os.path.join(OUT, sys.argv[1] if len(sys.argv) > 1 else 'moonstory')
SR = 44100
LENGTH = 130                    # PROMO_SONG.videoEnd
END = 107.56                    # PROMO_SONG.end: the end card
PROMO_LINES = [('contractswaiting.mp3', 7.75), ('armourpatrol.mp3', 19.5), ('outnow.mp3', END + 1.1)]
# Each job shot starts the contract afresh, so the game says this line only in the shot it starts;
# it goes where it belongs in the one job followed through, as the pad shot begins.
GAME_LINES = [('arrivingatthestation.mp3', 45.55)]
SKIP = {'mailNormal'}           # "You have mail" as the hub opens would talk over the opening line
VOICE_GAIN = 1.0
VOICE_RMS = .36                  # every Sonia line brought to this level (speech parts), then soft-limited
MUSIC_GAIN = .6                  # the whole track, evenly: no ducking, so Sonia sits clear of it by level alone
CHIRP = dict(volume=.18, minFreq=420, maxFreq=1600, meanGapMs=80, durationMs=78, highpass=170)   # audio.js defaults
CHIRP_GAIN = 0.6

def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 's16le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32).reshape(-1, 2) / 32768

def trim(a, thr=.004):
    m = np.abs(a).max(1); i = np.argmax(m > thr); j = len(m) - np.argmax(m[::-1] > thr)
    return a[max(0, i - int(.01 * SR)):j]

def level(a):
    m = np.abs(a).max(1); act = a[m > .02]
    return np.sqrt(np.mean(act ** 2)) if len(act) else 1e-3

def place(track, clip, at, gain=1.0):
    i = int(round(at * SR))
    if i >= len(track): return
    if i < 0: clip, i = clip[-i:], 0
    n = min(len(clip), len(track) - i)
    track[i:i + n] += clip[:n] * gain

def write(path, track):
    pcm = (np.clip(track, -1, 1) * 32767).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())

def logs(prefix):
    out = []
    for f in sorted(glob.glob(os.path.join(FOLDER, prefix + '-*.json'))): out += json.load(open(f))
    out.sort(key=lambda e: e['t']); return out

music = np.zeros((int(LENGTH * SR), 2), np.float32)
place(music, decode(os.path.join(HERE, 'montage-moonlight.ogg')), 0)

# Sonia
voice = np.zeros_like(music)
ref = float(np.mean([level(trim(decode(os.path.join(ROOT, 'voices', f)))) for f in ['3descendingtoplanet.mp3', 'deliverycomplete.mp3', 'arrivingatthestation.mp3']]))
lines = [(e['t'], os.path.join(ROOT, e['src'].lstrip('./')), False) for e in logs('voice') if e['key'] not in SKIP and e['t'] < END]   # nothing from the game over the end card
lines += [(at, os.path.join(HERE, 'release-voice', f), True) for f, at in PROMO_LINES]
lines += [(at, os.path.join(ROOT, 'voices', f), False) for f, at in GAME_LINES]
busy_until = 0.0; placed = []
for at, path, promo in sorted(lines):
    if at < busy_until: continue          # the game queues its lines; a line that would talk over another is left out
    if os.path.basename(path) == 'outnow.mp3':
        # outnow.mp3 says "Vector Space. Out now." as one sentence, so its "Vector Space" (0.23-1.24 s)
        # is flatter than the title line, which was written to get the emphasis right. As in the
        # montage: the title clip where that "Vector Space" was, then only the "Out now" (from 1.6 s).
        title, on = decode(os.path.join(HERE, 'vectorspace-title.mp3')), decode(path)
        title, rest = title * (VOICE_RMS / level(trim(title))), on[int(1.6 * SR):] * (VOICE_RMS / level(trim(on)))
        clip = np.zeros((max(int(.23 * SR) + len(title), int(1.6 * SR) + len(rest)), 2), np.float32)
        clip[int(.23 * SR):int(.23 * SR) + len(title)] += title; clip[int(1.6 * SR):int(1.6 * SR) + len(rest)] += rest
        at -= .23   # the other lines are trimmed to their first sound; this one keeps outnow.mp3's own lead-in
    else:
        clip = trim(decode(path))
        clip = clip * (VOICE_RMS / level(clip))
    place(voice, clip, at, VOICE_GAIN); busy_until = at + len(clip) / SR + .2; placed.append((round(at, 2), os.path.basename(path)))

# The data-transfer bleeps, between each logged start and the stop after it.
rng = np.random.default_rng(7)
def bleep(freq, dur, lvl):
    n = int(dur * SR); t = np.arange(n) / SR
    sq = np.sign(np.sin(2 * np.pi * freq * t)).astype(np.float32)
    a = np.exp(-2 * np.pi * CHIRP['highpass'] / SR); hp = np.empty_like(sq); prev_x = prev_y = 0.0
    for i, x in enumerate(sq): prev_y = a * (prev_y + x - prev_x); prev_x = x; hp[i] = prev_y   # one-pole high-pass
    attack, hold = min(.003, dur * .08), dur * .62
    env = np.where(t < attack, t / attack, np.where(t < hold, 1.0, np.exp(np.log(1e-4) * (t - hold) / max(1e-3, dur - hold))))
    return np.stack([hp * env * lvl] * 2, 1)
chirps = np.zeros_like(music); runs = []; on = None
for e in logs('sfx'):
    if e['name'] == 'chirp_start': on = e['t']
    elif e['name'] in ('chirp_stop', 'chirp_complete') and on is not None:
        if e['t'] > on: runs.append((on, e['t']))
        on = None
lo, hi = CHIRP['minFreq'], CHIRP['maxFreq']
for a, b in runs:
    t, last = a, 0.0
    while t < b:
        f = lo
        for _ in range(5):
            f = lo * (hi / lo) ** rng.random()
            if not last or abs(np.log2(f / last)) > .075: break
        last = f
        dur = CHIRP['durationMs'] * (.68 + rng.random() * .68) / 1000
        place(chirps, bleep(f, max(.028, dur), CHIRP['volume'] * (.82 + rng.random() * .28)), t, CHIRP_GAIN)
        gap = CHIRP['meanGapMs'] * ((.24 + rng.random() * .30) if rng.random() < .24 else (.72 + rng.random() * 1.45))
        t += max(18, gap) / 1000

write(os.path.join(OUT, 'moonstory-audio.wav'), np.tanh(music * MUSIC_GAIN + np.tanh(voice) + chirps * MUSIC_GAIN))
print('Sonia', placed, 'bleep runs', [(round(a, 2), round(b, 2)) for a, b in runs])
