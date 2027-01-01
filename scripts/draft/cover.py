# /// script
# requires-python = ">=3.10"
# dependencies = ["opencv-python-headless>=4.9,<5", "numpy", "pillow"]
# ///
"""Lead photo: real dishes cut out of the post's own photos and crowded onto the restaurant's own table.

  uv run --script cover.py <draft dir>     reads <dir>/cover.json, writes <dir>/photos/00.jpg and <dir>/check/cover-cuts.jpg

Looks like photos lifted and pasted on an iPhone: no shadow, no filter, no colour change, nothing generated.
Every dish keeps its own pixels, only cut, scaled evenly, turned and overlapped.
cover.json: { "size": [w, h],
  "base": {"photo", "scale", "at": [x, y] of its top left corner},   the best food photo, whole, with its own table
  "extend": [{"photo", "quad": [4 points, clockwise from top left], "to": [x, y, w, h], "over": true}],   more bare table beyond the base, or over it
  "pieces": [{"name", "photo", "shapes": [{"ellipse": [cx, cy, a, b]} | {"poly": [[x, y], ...]}], "refine": px,
              "scale", "angle", "at": [x, y]} | {..., "on_base": true}] }
Pieces are drawn in order, the last one on top; "at" is the centre of the cut-out on the canvas.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

SS = 4  # masks are drawn at 4x and reduced, for smooth edges


def load(d, name):
    return np.array(ImageOps.exif_transpose(Image.open(d / "photos" / name)).convert("RGB"))


def shape_mask(shapes, h, w):
    m = np.zeros((h * SS, w * SS), np.uint8)
    for s in shapes:
        if "ellipse" in s:
            cx, cy, a, b = (round(v * SS) for v in s["ellipse"])
            cv2.ellipse(m, (cx, cy), (a, b), 0, 0, 360, 255, -1)
        else:
            cv2.fillPoly(m, [np.array(s["poly"], np.int32) * SS], 255)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA)


def refine(img, mask, band):
    """Let GrabCut find the real edge, but only within `band` pixels of the hand-drawn outline."""
    hard = (mask > 127).astype(np.uint8)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * band + 1, 2 * band + 1))
    pad = cv2.copyMakeBorder(hard, band, band, band, band, cv2.BORDER_REPLICATE)
    inner = cv2.erode(pad, k)[band:-band, band:-band]
    outer = cv2.dilate(pad, k)[band:-band, band:-band]
    gc = np.where(inner == 1, cv2.GC_FGD, np.where(outer == 0, cv2.GC_BGD, np.where(hard == 1, cv2.GC_PR_FGD, cv2.GC_PR_BGD))).astype(np.uint8)
    cv2.grabCut(img[:, :, ::-1].copy(), gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    m = np.isin(gc, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8) * 255
    n, lab, stat, _ = cv2.connectedComponentsWithStats(m)
    m = np.where(lab == 1 + np.argmax(stat[1:, cv2.CC_STAT_AREA]), 255, 0).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    m = cv2.medianBlur(cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))), 9)
    return cv2.GaussianBlur(cv2.erode(m, np.ones((3, 3), np.uint8)), (0, 0), 0.8)


def cut(d, p, base):
    img = load(d, p["photo"])
    mask = shape_mask(p["shapes"], *img.shape[:2])
    if p.get("refine"):
        mask = refine(img, mask, p["refine"])
    im = Image.fromarray(np.dstack([img, mask]))
    box = im.getchannel("A").getbbox()
    scale = base["scale"] if p.get("on_base") else p["scale"]
    if p.get("on_base"):  # the base photo's own dish, lifted over its neighbours without moving it
        p["at"] = [base["at"][k] + (box[k] + box[k + 2]) / 2 * scale for k in (0, 1)]
    im = im.crop(box)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    return im.rotate(p.get("angle", 0), Image.BICUBIC, expand=True)


def table(d, c):
    """The best food photo as it is, with more of the same table where the photo ends."""
    w, h = c["size"]
    b = c["base"]
    photo = Image.fromarray(load(d, b["photo"]))
    photo = photo.resize((round(photo.width * b["scale"]), round(photo.height * b["scale"])), Image.LANCZOS)
    out = Image.new("RGB", (w, h))
    def lay(e):
        x, y, ew, eh = e["to"]
        M = cv2.getPerspectiveTransform(np.float32(e["quad"]), np.float32([[0, 0], [ew, 0], [ew, eh], [0, eh]]))
        out.paste(Image.fromarray(cv2.warpPerspective(load(d, e["photo"]), M, (ew, eh), flags=cv2.INTER_CUBIC)), (x, y))

    under = [e for e in c.get("extend", []) if not e.get("over")]
    for e in under:
        lay(e)
    out.paste(photo, tuple(b["at"]))
    for e in c.get("extend", []):
        if e.get("over"):  # bare table over something of the base photo that should not show twice
            lay(e)
    return out.convert("RGBA")


def main(d):
    c = json.loads((d / "cover.json").read_text(encoding="utf-8"))
    out = table(d, c)
    cuts = []
    for p in c["pieces"]:
        im = cut(d, p, c["base"])
        cuts.append(im)
        layer = Image.new("RGBA", out.size, (0, 0, 0, 0))
        layer.paste(im, (round(p["at"][0] - im.width / 2), round(p["at"][1] - im.height / 2)))
        out.alpha_composite(layer)
    out.convert("RGB").save(d / "photos" / "00.jpg", quality=95, subsampling=0)
    sheet = Image.new("RGB", (sum(i.width + 10 for i in cuts), max(i.height for i in cuts)), (255, 0, 255))
    x = 0
    for i in cuts:
        sheet.paste(i, (x, 0), i)
        x += i.width + 10
    (d / "check").mkdir(exist_ok=True)
    sheet.save(d / "check" / "cover-cuts.jpg", quality=90)
    print("saved", d / "photos" / "00.jpg", out.size)


main(Path(sys.argv[1]))
