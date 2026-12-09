# Builds the release video's soundtracks: the Mars edit (promo/release-mars.ogg), Sonia, and the
# game's own sound effects, all logged with their times during the render (render-release.mjs).
#   python promo/mix-release-audio.py [folder]    (folder under promo/out, default "release")
# writes promo/out/release-audio.wav (music, Sonia and the game sounds) and
#        promo/out/release-audio-music.wav (music and Sonia only).
# Sonia: her two promo lines (promo/release-voice, rendered with edge-tts, en-GB-SoniaNeural) and
# the game's own lines where the game called them during the job (up to the burst). The promo
# lines are matched to the loudness of the game's lines. The music is never turned down under her
# (game music: no ducking, no quietening).
import base64, glob, io, json, os, subprocess, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'out')
FOLDER = os.path.join(OUT, sys.argv[1] if len(sys.argv) > 1 else 'release')
SR = 44100
LENGTH = 102.1          # PROMO_SONG.videoEnd
BURST = 46.41           # game lines only up to here: the burst is music and action
PROMO_LINES = [('contractswaiting.mp3', .55), ('outnow.mp3', 94.0)]
# Each job shot starts the contract afresh, so the game says a line only once; these two of its
# own lines are put where they belong in the one job followed through.
GAME_LINES = [('arrivingatthestation.mp3', 33.4)]   # "Delivery complete" is the game's own, at the pad
SKIP = {'mailNormal'}   # "You have mail" as the hub opens would talk over the opening line
VOICE_GAIN = 1.0
SFX_GAIN = .32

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
place(music, decode(os.path.join(HERE, 'release-mars.ogg')), 0)
# Mars opens soft and builds for 46 s; as game music it must be as present there as when it is
# loud, so the opening is lifted (never turned down) and the lift eases off as the full orchestra
# comes in at the burst.
LIFT_DB, LIFT_END, LIFT_EASE = 7.0, BURST, 4.0
t = np.arange(len(music)) / SR
lift = np.clip((LIFT_END - t) / LIFT_EASE, 0, 1) * LIFT_DB
music *= (10 ** (lift / 20))[:, None]

# Sonia
voice = np.zeros_like(music)
game_lines = [e for e in logs('voice') if e['t'] < BURST and e['key'] not in SKIP]
ref = [level(trim(decode(os.path.join(ROOT, 'voices', f)))) for f in ['3descendingtoplanet.mp3', 'deliverycomplete.mp3', 'arrivingatthestation.mp3']]
ref = float(np.mean(ref))
busy_until = 0.0; placed = []
lines = [(e['t'], os.path.join(ROOT, e['src'].lstrip('./')), False) for e in game_lines]
lines += [(at, os.path.join(HERE, 'release-voice', f), True) for f, at in PROMO_LINES]
lines += [(at, os.path.join(ROOT, 'voices', f), False) for f, at in GAME_LINES]
for at, path, promo in sorted(lines):
    if at < busy_until: continue          # the game queues its lines; here a line that would talk over another is left out
    clip = trim(decode(path))
    if promo: clip = clip * (ref / level(clip))
    place(voice, clip, at, VOICE_GAIN); busy_until = at + len(clip) / SR + .2; placed.append((round(at, 2), os.path.basename(path)))

# The game's effects, one WAV each (exported as base64 text by the capture server, D.exportSfx()).
sfx = {}
for f in os.listdir(os.path.join(OUT, 'sfx')):
    if f.endswith('.txt'):
        with wave.open(io.BytesIO(base64.b64decode(open(os.path.join(OUT, 'sfx', f)).read()))) as w:
            a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
            if w.getframerate() != SR:
                a = np.interp(np.linspace(0, len(a), int(len(a) * SR / w.getframerate()), endpoint=False), np.arange(len(a)), a)
            sfx[f[:-4]] = np.stack([a, a], 1)
log = logs('sfx')
fx = np.zeros_like(music); crackle = np.zeros_like(music)
for e in log:
    if e['name'] in sfx:
        place(fx, sfx[e['name']], e['t'], e['v'])
        if e['name'].startswith('disconnect'): place(crackle, sfx[e['name']], e['t'], e['v'])
write(os.path.join(OUT, 'release-audio-music.wav'), np.tanh(music + voice + crackle * .7))
write(os.path.join(OUT, 'release-audio.wav'), np.tanh(music + voice + fx * SFX_GAIN))   # tanh: a soft limiter for the busy fights
print('sounds', len(log), 'Sonia', placed)
