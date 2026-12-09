# Builds the soundtracks for "A day at the office": Morning Mood from the start, Sonia reading the
# contracts (promo/day-voice, placed where day-scenes.js puts them: day.json from the render), and
# the game's own sound effects logged during the render.
#   python promo/mix-day-audio.py [folder]    (folder under promo/out, default "day")
# writes promo/out/day-audio.wav (music, Sonia and the game sounds) and
#        promo/out/day-audio-music.wav (music and Sonia only).
# The music is never turned down under Sonia or the fights (game music: no ducking). It fades out
# only over the end card's last seconds, where the video ends part way through the piece.
import base64, glob, io, json, os, subprocess, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'out')
FOLDER = os.path.join(OUT, sys.argv[1] if len(sys.argv) > 1 else 'day')
SR = 44100
DAY = json.load(open(os.path.join(FOLDER, 'day.json')))
LENGTH = DAY['videoEnd']
VOICE_GAIN = 1.25       # over the music: she has to be heard over a whole orchestra
SFX_GAIN = .6        # the fights loud against the calm music: that is the joke
FADE = 3.0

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

music = np.zeros((int(LENGTH * SR), 2), np.float32)
place(music, decode(os.path.join(ROOT, 'music', 'calm', 'morningmood.ogg')), 0)
t = np.arange(len(music)) / SR
music *= np.clip((LENGTH - t) / FADE, 0, 1)[:, None]

# Sonia, matched to the loudness of the game's own lines.
ref = float(np.mean([level(trim(decode(os.path.join(ROOT, 'voices', f)))) for f in ['3descendingtoplanet.mp3', 'deliverycomplete.mp3', 'arrivingatthestation.mp3']]))
voice = np.zeros_like(music)
for v in DAY['voice']:
    clip = trim(decode(os.path.join(HERE, 'day-voice', v['key'] + '.mp3')))
    place(voice, clip * (ref / level(clip)), v['at'], VOICE_GAIN)

sfx = {}
for f in os.listdir(os.path.join(OUT, 'sfx')):
    if f.endswith('.txt'):
        with wave.open(io.BytesIO(base64.b64decode(open(os.path.join(OUT, 'sfx', f)).read()))) as w:
            a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
            if w.getframerate() != SR:
                a = np.interp(np.linspace(0, len(a), int(len(a) * SR / w.getframerate()), endpoint=False), np.arange(len(a)), a)
            sfx[f[:-4]] = np.stack([a, a], 1)
log = []
for f in sorted(glob.glob(os.path.join(FOLDER, 'sfx-*.json'))): log += json.load(open(f))
fx = np.zeros_like(music)
for e in log:
    if e['name'] in sfx: place(fx, sfx[e['name']], e['t'], e['v'])
write(os.path.join(OUT, 'day-audio-music.wav'), np.tanh(music + voice))
write(os.path.join(OUT, 'day-audio.wav'), np.tanh(music + voice + fx * SFX_GAIN))
print('sounds', len(log), 'Sonia', [(round(v['at'], 2), v['key']) for v in DAY['voice']])
