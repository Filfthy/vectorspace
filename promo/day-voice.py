# Sonia's lines for "A day at the office": the contracts' own words (as the board shows them under
# the seeds in day-scenes.js), rendered with edge-tts (en-GB-SoniaNeural) into promo/day-voice/,
# then their lengths written into day-scenes.js (the DUR line), which times the scenes from them.
#   python promo/day-voice.py
import json, os, re, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'day-voice')
LINES = {
    'title': 'Vector Space. A day at the office.',
    'taco-a': 'Dude, a deep-rock mining base ordered an order with very specific sauce instructions. Grab it from the Taco Beacon and fly it out.',
    'taco-b': 'Heads up, there are usually pirates hanging around the mines, so maybe bring the guns.',
    'parcel-a': 'Deliver private client package to the marked penthouse receiving room.',
    'parcel-b': 'The contents are none of your concern.',
    'rocks-a': 'Sweetie, traffic control has tagged the dangerous rocks.',
    'rocks-b': 'Go flex those guns for me and make the lane pretty again before my haulers move.',
    'customs-a': 'The Customs Authority believes a ring of scanners makes a lane honest.',
    'customs-b': 'Fly through the dark parts of each ring and we shall keep that belief intact for them.',
    'factory-a': 'We found another one. A Partition War factory on an outer moon, still building drones for a war that ended before I was born.',
    'factory-b': 'Break the screen, take down its six generators, breach the bunker and destroy the reactor.',
    'core-a': 'The moon base is a declared hard target.',
    'core-b': 'Engage defenders with extreme prejudice and leave the reactor non-functional.',
    'end': 'Vector Space. Out now.',
}

def spoken(path, thr=.004, sr=22050):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True, check=True).stdout
    a = np.abs(np.frombuffer(raw, np.int16) / 32768); i = np.argmax(a > thr); j = len(a) - np.argmax(a[::-1] > thr)
    return round((j - i) / sr + .02, 2)

os.makedirs(OUT, exist_ok=True)
dur = {}
for key, text in LINES.items():
    path = os.path.join(OUT, key + '.mp3')
    subprocess.run(['edge-tts', '--voice', 'en-GB-SoniaNeural', '--rate=-6%', '--text', text, '--write-media', path], check=True, capture_output=True)
    dur[key] = spoken(path)
p = os.path.join(HERE, 'day-scenes.js'); s = open(p, encoding='utf-8').read()
s = re.sub(r'^const DUR=.*$', 'const DUR=' + json.dumps(dur) + ';', s, count=1, flags=re.M)
open(p, 'w', encoding='utf-8').write(s)
print(dur)
