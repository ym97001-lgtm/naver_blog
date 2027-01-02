# /// script
# requires-python = ">=3.10"
# dependencies = ["opencv-python-headless>=4.9,<5", "numpy", "pillow"]
# ///
"""Turn every video of a post into a GIF of its best moment (the user's rule, 2027-01-02: GIFs, never videos).

Put the original files in <draft dir>/videos/, then:
  uv run --script video_gif.py scan <draft dir>  -> videos/sheets/<video>.jpg (one picture every 0.3 s or more) + videos/gifs.json
  (look at every sheet, set "start" and "seconds" in gifs.json by what the scene shows, see "why")
  uv run --script video_gif.py make <draft dir>  -> photos/videoNN.gif + videos/check/videoNN.jpg (frames of the result)

NN is the number of the video in the draft ([영상 NN]), found by file size, then by play time.
scan only suggests the sharpest and steadiest stretch. It cannot tell food from a wall: the choice is made by eye.
Same shape as the GIFs in the user's published posts: about 3 s, 10 frames a second, no speed-up.
A 16:9 video becomes 4:3 (upright 9:16 becomes 3:4) by cutting the long side, never by stretching (user, 2027-01-02).
"focus" in gifs.json says which part stays: 0 = top or left, 0.5 = middle, 1 = bottom or right.
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

VIDEO_EXT = {".mp4", ".mov", ".m4v", ".avi", ".webm"}
FPS, SECONDS = 10, 3.0
SIDES = (640, 560, 480)  # long side in px; the next one is used when the file is over MAX_MB
MAX_MB = 8
WORKERS = max(1, min(4, (os.cpu_count() or 2) - 1))


def read(path, start=0.0, seconds=None, side=640):
    """RGB frames at FPS, upright, as [(time, frame)]."""
    cap = cv2.VideoCapture(str(path))
    rate = cap.get(cv2.CAP_PROP_FPS) or 30
    out, i, due = [], 0, start
    while cap.grab():
        t = i / rate
        i += 1
        if seconds and t >= start + seconds - 1e-6:
            break
        if t + 0.5 / rate < due:
            continue
        ok, f = cap.retrieve()
        if not ok:
            break
        k = side / max(f.shape[:2])
        if k < 1:
            f = cv2.resize(f, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        out.append((t, cv2.cvtColor(f, cv2.COLOR_BGR2RGB)))
        due += 1 / FPS
    cap.release()
    if not out:
        raise SystemExit(f"cannot read {path}")
    return out


def to_4_3(frames, focus):
    h, w = frames[0][1].shape[:2]
    if max(w, h) / min(w, h) < 1.6:  # 4:3 and squarer videos stay as they are
        return frames
    long = round(min(w, h) * 4 / 3)
    at = round((max(w, h) - long) * min(1, max(0, focus)))
    return [(t, f[:, at:at + long] if w > h else f[at:at + long]) for t, f in frames]


def suggest(frames):
    """Start of the stretch that is sharp, not shaking and not frozen."""
    gray = [cv2.resize(cv2.cvtColor(f, cv2.COLOR_RGB2GRAY), (270, 270)) for _, f in frames]
    sharp = np.array([cv2.Laplacian(g, cv2.CV_64F).var() for g in gray])
    shake, moves = [0.0], [0.0]
    for a, b in zip(gray, gray[1:]):
        shake.append(float(np.hypot(*cv2.phaseCorrelate(np.float32(a), np.float32(b))[0])))
        moves.append(float(cv2.absdiff(a, b).mean()))
    n = min(len(frames), round(SECONDS * FPS))
    score = lambda i: (sharp[i:i + n].mean() / (sharp.max() + 1e-6) - min(1, np.mean(shake[i:i + n]) / 8)
                       + 0.4 * min(1, np.mean(moves[i:i + n]) / 6))
    return round(frames[max(range(len(frames) - n + 1), key=score)][0], 1)


def sheet(frames, out, step):
    cells = frames[::step]
    tile = Image.fromarray(cells[0][1])
    tile.thumbnail((240, 240))
    w, h = tile.size
    cols = min(len(cells), 6)
    im = Image.new("RGB", (cols * (w + 4), -(-len(cells) // cols) * (h + 4)), "white")
    for i, (t, f) in enumerate(cells):
        c = Image.fromarray(f).resize((w, h))
        d = ImageDraw.Draw(c)
        d.rectangle((0, 0, 46, 14), fill="black")
        d.text((3, 1), f"{t:.1f}s", fill="white")
        im.paste(c, (i % cols * (w + 4), i // cols * (h + 4)))
    im.save(out, quality=85)


def draft_videos(folder):
    path, found = folder / "original.json", []

    def walk(o):
        if isinstance(o, dict):
            if o.get("@ctype") == "video":
                found.append(o)
            o = list(o.values())
        if isinstance(o, list):
            for v in o:
                walk(v)
    if path.exists():
        walk(json.loads(path.read_text(encoding="utf-8")))
    return found


def match(files, videos, seconds):
    """{file name: number in the draft}. Same byte size first, then the only video with the same length."""
    left, numbers = dict(enumerate(videos, 1)), {}
    for p in files:
        n = next((n for n, v in left.items() if v.get("fileSize") == p.stat().st_size), None)
        if n:
            numbers[p.name] = n
            left.pop(n)
    for p in files:
        near = [n for n, v in left.items() if abs(v.get("playTime", 0) - seconds[p.name]) < 0.1]
        if p.name not in numbers and len(near) == 1:
            numbers[p.name] = near[0]
            left.pop(near[0])
    return numbers, left


def read_small(path):
    return read(path, side=480)


def cmd_scan(folder):
    src = folder / "videos"
    files = sorted(p for p in src.glob("*") if p.suffix.lower() in VIDEO_EXT)
    if not files:
        raise SystemExit(f"no video files in {src}")
    (src / "sheets").mkdir(exist_ok=True)
    plan_file = src / "gifs.json"
    old = {g["file"]: g for g in json.loads(plan_file.read_text(encoding="utf-8"))} if plan_file.exists() else {}
    with ProcessPoolExecutor(max_workers=WORKERS) as pool:
        scanned = dict(zip([p.name for p in files], pool.map(read_small, files)))
    seconds = {n: f[-1][0] + 1 / FPS for n, f in scanned.items()}
    videos = draft_videos(folder)
    numbers, left = match(files, videos, seconds)
    free = iter(range(len(videos) + 1, 1000))
    plan = []
    for p in files:
        frames = scanned[p.name]
        sheet(frames, src / "sheets" / f"{p.stem}.jpg", max(3, -(-len(frames) // 30)))
        number = numbers.get(p.name) or next(free)
        plan.append({**old.get(p.name, {"start": suggest(frames), "seconds": SECONDS, "focus": 0.5, "why": ""}), "file": p.name, "gif": f"video{number:02d}.gif"})
        note = "" if p.name in numbers or not videos else "  NOT MATCHED to a video of the draft: set gif by hand"
        print(f"{p.name}  {seconds[p.name]:.1f}s  -> {plan[-1]['gif']}  start {plan[-1]['start']}{note}")
    plan_file.write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
    for n in left:
        print(f"MISSING FILE for [영상 {n}] ({videos[n - 1].get('playTime', 0):.1f}s)")


def save(frames, out):
    # One palette for the whole GIF: colors do not flicker, and a palette per frame took 17 s a video
    some = [Image.fromarray(f).resize((160, 160)) for _, f in frames[::3]]
    strip = Image.new("RGB", (160 * len(some), 160))
    for i, im in enumerate(some):
        strip.paste(im, (160 * i, 0))
    palette = strip.quantize(256, method=Image.Quantize.MEDIANCUT)
    for side in SIDES:
        ims = []
        for _, f in frames:
            im = Image.fromarray(f)
            im.thumbnail((side, side), Image.LANCZOS)
            ims.append(im.quantize(palette=palette, dither=Image.Dither.FLOYDSTEINBERG))
        ims[0].save(out, save_all=True, append_images=ims[1:], duration=1000 // FPS, loop=0, optimize=False)
        if out.stat().st_size <= MAX_MB * 1e6:
            break
    return ims[0].size


def make_one(job):
    folder, g = job
    # read larger than the GIF: cutting to 4:3 takes a quarter of the long side
    frames = to_4_3(read(folder / "videos" / g["file"], g["start"], g["seconds"], side=1000), g.get("focus", 0.5))
    out = folder / "photos" / g["gif"]
    size = save(frames, out)
    sheet(frames, folder / "videos" / "check" / f"{out.stem}.jpg", 3)
    return f"{g['gif']}  {size[0]}x{size[1]}  {len(frames)} frames  {out.stat().st_size / 1e6:.1f} MB  {g['why']}"


def cmd_make(folder):
    src = folder / "videos"
    plan = json.loads((src / "gifs.json").read_text(encoding="utf-8"))
    undecided = [g["file"] for g in plan if not g["why"]]
    if undecided:
        raise SystemExit(f'look at the sheets first, then write "why" (the scene) for: {undecided}')
    if len({g["gif"] for g in plan}) != len(plan):
        raise SystemExit("two videos have the same gif name in gifs.json")
    (src / "check").mkdir(exist_ok=True)
    (folder / "photos").mkdir(exist_ok=True)
    with ProcessPoolExecutor(max_workers=WORKERS) as pool:
        for line in pool.map(make_one, [(folder, g) for g in plan]):
            print(line, flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("scan", "make"):
        sys.exit(__doc__)
    {"scan": cmd_scan, "make": cmd_make}[sys.argv[1]](Path(sys.argv[2]))
