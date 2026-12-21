#!/usr/bin/env python3
# Reel voice worker (owner, 2026-12-20): renders the narration of every reel still without audio with
# Kokoro (kokoro-onnx, free, local) in the reel's own voice, and uploads it with per-line timings to
# POST /api/reel/audio. Runs in .github/workflows/reel-voice.yml twice a day, and by hand for backfills.
#
#   APP_URL=... AUDIT_SECRET=... python3 tools/reel-voice.py --model-dir <dir with kokoro-v1.0.onnx, voices-v1.0.bin>
#   python3 tools/reel-voice.py --model-dir <dir> --from-json reels.json --out <dir>   (no upload: writes mp3 + timing)
#
# Needs: kokoro-onnx, soundfile, numpy, ffmpeg. Prints ids, durations and sizes only; never the secret.
import argparse, json, os, subprocess, sys, tempfile, urllib.request

# Keep in step with shared/reel.ts VOICE_SPEED (tests/server/reel-voice.test.ts checks they agree).
VOICE_SPEED = {"af_heart": 1.06, "am_michael": 1.1, "bf_emma": 1.06, "am_fenrir": 1.06, "af_nicole": 1.42, "bm_george": 1.18}
PAUSE_END, PAUSE_MID = 0.22, 0.12  # seconds of silence after a sentence / a clause


def api(method, path, body=None, headers=None):
    url = os.environ["APP_URL"].rstrip("/") + path
    h = {"authorization": "Bearer " + os.environ["AUDIT_SECRET"], **(headers or {})}
    req = urllib.request.Request(url, data=body, method=method, headers=h)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode())


def render(kokoro, reel, out_mp3):
    import numpy as np, soundfile as sf
    voice = reel["voice"]
    speed = VOICE_SPEED.get(voice, 1.06)
    parts, lines, t, sr = [], [], 0.0, 24000
    for line in reel["lines"]:
        text = line["text"]
        a, sr = kokoro.create(text, voice=voice, speed=speed, lang="en-us")
        idx = np.where(np.abs(a) > 0.01)[0]  # trim the model's own leading/trailing silence
        if len(idx):
            a = a[max(0, idx[0] - 600): idx[-1] + 1200]
        lines.append({"start": round(t, 3), "end": round(t + len(a) / sr, 3)})
        parts.append(a)
        t += len(a) / sr
        gap = PAUSE_END if text.rstrip().endswith((".", "?", "!")) else PAUSE_MID
        parts.append(np.zeros(int(sr * gap), dtype=a.dtype))
        t += gap
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, "v.wav")
        sf.write(wav, np.concatenate(parts), sr)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-b:a", "56k", out_mp3], check=True)
    return {"voice": voice, "duration": round(t, 2), "lines": lines}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model-dir", required=True)
    ap.add_argument("--from-json", help="a JSON file shaped like GET /api/reel/pending; skips the API read")
    ap.add_argument("--out", help="write <id>.mp3 and <id>.json here instead of uploading")
    ap.add_argument("--limit", type=int, default=40)
    a = ap.parse_args()
    if a.from_json:
        data = json.load(open(a.from_json))
        pending = data["reels"] if isinstance(data, dict) else data
    else:
        pending = api("GET", "/api/reel/pending")["reels"]
    pending = pending[: a.limit]
    print(f"reel-voice: {len(pending)} reels to voice", flush=True)
    if not pending:
        return 0
    from kokoro_onnx import Kokoro
    kokoro = Kokoro(os.path.join(a.model_dir, "kokoro-v1.0.onnx"), os.path.join(a.model_dir, "voices-v1.0.bin"))
    failed = 0
    for item in pending:
        sid, reel = item["id"], item["reel"]
        try:
            with tempfile.TemporaryDirectory() as d:
                mp3 = os.path.join(d, "a.mp3")
                timing = render(kokoro, reel, mp3)
                body = open(mp3, "rb").read()
                if a.out:
                    os.makedirs(a.out, exist_ok=True)
                    open(os.path.join(a.out, sid + ".mp3"), "wb").write(body)
                    json.dump(timing, open(os.path.join(a.out, sid + ".json"), "w"))
                else:
                    r = api("POST", "/api/reel/audio?id=" + urllib.request.quote(sid), body,
                            {"content-type": "audio/mpeg", "x-reel-timing": json.dumps(timing)})
                    timing["tag"] = r.get("tag")
                print(f"reel-voice: {sid} {timing['voice']} {timing['duration']}s {len(body) // 1024} KB", flush=True)
        except Exception as e:  # one bad reel must not stop the rest
            failed += 1
            print(f"reel-voice: {sid} failed: {type(e).__name__}: {str(e)[:200]}", file=sys.stderr, flush=True)
    return 1 if failed and failed == len(pending) else 0


if __name__ == "__main__":
    sys.exit(main())
