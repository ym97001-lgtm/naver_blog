# /// script
# requires-python = ">=3.10"
# dependencies = ["opencv-python-headless>=4.9,<5", "numpy", "pillow"]
# ///
"""Find faces in photos and blur the faces only.

Two steps, so the boxes can be checked before anything is replaced:
  uv run --script blur_faces.py detect <photo dir> <work dir>  -> work/faces.json + work/preview/*.jpg
  uv run --script blur_faces.py apply  <photo dir> <work dir>  -> work/blurred/* (photos with a box only)

Red boxes (score >= 0.6) are blurred. Orange boxes are unsure: listed under "maybe", not blurred.
Edit faces.json between the steps: delete wrong boxes, move real ones from "maybe" to "faces",
add missed ones as [x, y, w, h] in pixels of the upright photo. Originals are never modified.
Model: YuNet (MIT), https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps, ImageSequence

MODEL = Path(__file__).parent / "models" / "face_detection_yunet_2023mar.onnx"
PHOTO_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
SURE = 0.6
MAYBE = 0.5
SIDES = (1000, 2000)  # long side in px: the larger one finds the small faces of other guests
PAD = 0.18  # grow the box so chin and forehead are covered


def iou_small(a, b):
    """Intersection over the smaller box: also merges a box nested in another."""
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[0] + a[2], b[0] + b[2]), min(a[1] + a[3], b[1] + b[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    return inter / max(1, min(a[2] * a[3], b[2] * b[3]))


def detect(rgb, net):
    h, w = rgb.shape[:2]
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    found = []
    for side in SIDES:
        k = side / max(w, h)
        im = cv2.resize(bgr, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        net.setInputSize((im.shape[1], im.shape[0]))
        _, rows = net.detect(im)
        for r in rows if rows is not None else []:
            found.append((float(r[-1]), [float(v) / k for v in r[:4]]))
    keep = []
    for score, box in sorted(found, key=lambda f: -f[0]):
        if all(iou_small(box, k) < 0.4 for _, k in keep):
            keep.append((score, box))
    return [{"box": [round(v) for v in box], "score": round(score, 2)} for score, box in keep]


def blur(image, boxes):
    """Pixelate then smooth inside an ellipse: the face cannot be recovered, the rest stays sharp."""
    a = np.array(image.convert("RGB"))
    H, W = a.shape[:2]
    for x, y, w, h in boxes:
        x0, y0 = max(0, int(x - w * PAD)), max(0, int(y - h * PAD * 1.6))
        x1, y1 = min(W, int(x + w * (1 + PAD))), min(H, int(y + h * (1 + PAD)))
        if x1 - x0 < 2 or y1 - y0 < 2:
            continue
        part = a[y0:y1, x0:x1]
        ph, pw = part.shape[:2]
        small = cv2.resize(part, (max(1, min(6, pw)), max(1, min(6, ph))), interpolation=cv2.INTER_AREA)
        soft = cv2.resize(small, (pw, ph), interpolation=cv2.INTER_CUBIC)
        mask = np.zeros((ph, pw), np.float32)
        cv2.ellipse(mask, (pw // 2, ph // 2), (pw // 2, ph // 2), 0, 0, 360, 1, -1)
        mask = cv2.GaussianBlur(mask, (0, 0), max(1, pw * 0.03))[..., None]
        a[y0:y1, x0:x1] = (soft * mask + part * (1 - mask)).clip(0, 255).astype(np.uint8)
    return Image.fromarray(a)


def photos(folder):
    return sorted(p for p in Path(folder).iterdir() if p.suffix.lower() in PHOTO_EXT)


def frames(path):
    with Image.open(path) as im:
        if getattr(im, "is_animated", False):
            return [f.convert("RGB").copy() for f in ImageSequence.Iterator(im)]
        return [ImageOps.exif_transpose(im).convert("RGB")]


def preview(image, faces, maybe, out):
    im = image.copy()
    d = ImageDraw.Draw(im)
    line = max(2, im.width // 250)
    for group, color in ((faces, "red"), (maybe, "orange")):
        for i, f in enumerate(group):
            x, y, w, h = f["box"]
            d.rectangle((x, y, x + w, y + h), outline=color, width=line)
            d.text((x, max(0, y - 14)), f"{i} {f['score']}", fill=color)
    im.thumbnail((1100, 1100))
    im.save(out, quality=85)


def scan(job):
    p, preview_dir = job
    cv2.setNumThreads(1)  # one photo per core beats several threads per photo
    net = cv2.FaceDetectorYN.create(str(MODEL), "", (320, 320), MAYBE, 0.3, 5000)
    fs = frames(p)
    # A GIF gets every face seen in any sampled frame, blurred in all frames
    faces = []
    for f in fs[:: max(1, len(fs) // 8)]:
        for face in detect(np.array(f), net):
            if all(iou_small(face["box"], k["box"]) < 0.6 for k in faces):
                faces.append(face)
    sure = [f for f in faces if f["score"] >= SURE]
    maybe = [f for f in faces if f["score"] < SURE]
    if faces:
        preview(fs[0], sure, maybe, preview_dir / (p.stem + ".jpg"))
    return p.name, {"size": list(fs[0].size), "frames": len(fs), "faces": sure, "maybe": maybe}


def cmd_detect(src, work):
    out = work / "preview"
    out.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(max_workers=max(1, (os.cpu_count() or 2) - 1)) as pool:
        report = dict(pool.map(scan, [(p, out) for p in photos(src)]))
    for name, r in report.items():
        print(name, "faces", len(r["faces"]), "maybe", len(r["maybe"]))
    (work / "faces.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")


def cmd_apply(src, work):
    out = work / "blurred"
    out.mkdir(parents=True, exist_ok=True)
    report = json.loads((work / "faces.json").read_text(encoding="utf-8"))
    for p in photos(src):
        boxes = [f["box"] if isinstance(f, dict) else f for f in report.get(p.name, {}).get("faces", [])]
        if not boxes:
            continue
        done = [blur(f, boxes) for f in frames(p)]
        if len(done) > 1:
            with Image.open(p) as im:
                ms = im.info.get("duration", 100)
            done[0].save(out / p.name, save_all=True, append_images=done[1:], duration=ms, loop=0)
        else:
            # Saved without EXIF on purpose: no GPS position in the published photo
            done[0].save(out / (p.stem + ".jpg"), quality=93)
        print("blurred", p.name, len(boxes))


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in ("detect", "apply"):
        sys.exit(__doc__)
    {"detect": cmd_detect, "apply": cmd_apply}[sys.argv[1]](Path(sys.argv[2]), Path(sys.argv[3]))
