import os, subprocess, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
here = os.path.dirname(os.path.abspath(__file__))
k = Kokoro(os.path.join(here,'model/kokoro-v1.0.onnx'), os.path.join(here,'model/voices-v1.0.bin'))
text = "A robot walks into Walmart and buys a TV. Walmart never sees the shopper's face. And Walmart is thrilled."
for v in ['af_heart','am_michael','bf_emma','am_fenrir','af_nicole','bm_george']:
    a, sr = k.create(text, voice=v, speed=1.05, lang='en-us')
    w = f'out/sample-{v}.wav'; sf.write(w, a, sr)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-ac','1','-b:a','48k',w[:-4]+'.mp3'],check=True); os.remove(w)
