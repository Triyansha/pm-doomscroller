# Renders each script line by line with Kokoro, joins the lines with short pauses, writes an mp3 per
# script/voice and a timing JSON (line start/end in seconds) so captions and shots cut on line boundaries.
import json, subprocess, sys, os
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

here = os.path.dirname(os.path.abspath(__file__))
k = Kokoro(os.path.join(here, 'model/kokoro-v1.0.onnx'), os.path.join(here, 'model/voices-v1.0.bin'))
scripts = json.load(open(os.path.join(here, os.environ.get('SCRIPTS', 'scripts.json'))))
jobs = [a.split(':') for a in sys.argv[1:]]  # script:voice:speed
out = os.path.join(here, os.environ.get('OUT', 'out')); os.makedirs(out, exist_ok=True)
timing = {}
for name, voice, speed in jobs:
    parts, t, lines, sr = [], 0.0, [], 24000
    for text, shot, *rest in scripts[name]['lines']:
        a, sr = k.create(text, voice=voice, speed=float(speed), lang='en-us')
        # trim leading/trailing near-silence so pauses are ours
        idx = np.where(np.abs(a) > 0.01)[0]
        if len(idx): a = a[max(0, idx[0] - 600): idx[-1] + 1200]
        lines.append({'text': text, 'shot': shot, 'act': (rest or [''])[0], 'start': round(t, 3), 'end': round(t + len(a) / sr, 3)})
        parts.append(a); t += len(a) / sr
        gap = 0.22 if text.endswith(('.', '?')) else 0.12
        parts.append(np.zeros(int(sr * gap), dtype=a.dtype)); t += gap
    wav = os.path.join(out, f'{name}-{voice}.wav')
    sf.write(wav, np.concatenate(parts), sr)
    mp3 = wav[:-4] + '.mp3'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '56k', mp3], check=True)
    os.remove(wav)
    timing[f'{name}-{voice}'] = {'duration': round(t, 2), 'lines': lines}
    print(name, voice, f'{t:.1f}s', os.path.getsize(mp3) // 1024, 'KB')
prev = os.path.join(out, 'timing.json')
allt = json.load(open(prev)) if os.path.exists(prev) else {}
allt.update(timing)
json.dump(allt, open(prev, 'w'), indent=1)
