"""Dump posts-full.json as a readable markdown file in document order.

Usage: python -I -X utf8 scripts/analyze/dump.py analysis/posts-full.json analysis/posts-dump.md

Formatting marks (only when the crawl has them and the value is not the default):
  <c ...> before a paragraph = align center/right, font size, color, bold, background.
  [IMG slide x3 | caption] = image layout kind, photo count, caption.
"""
import json
import sys

src, dst = sys.argv[1], sys.argv[2]
posts = json.load(open(src, encoding="utf-8"))


def mark(f):
    parts = []
    if f.get("align", "left") != "left":
        parts.append(f["align"])
    parts += [s for s in f.get("fs", []) if s not in ("fs15", "fs16")]
    parts += f.get("color", [])
    parts += ["bg:" + c for c in f.get("bg", [])]
    if f.get("bold"):
        parts.append("B")
    if f.get("underline"):
        parts.append("U")
    return f"<{' '.join(parts)}> " if parts else ""


def text_lines(b):
    fmt = b.get("fmt") or [{}] * len(b["paras"])
    return "\n".join((mark(f) + x) if x else "·" for x, f in zip(b["paras"], fmt))


out = []
for p in posts:
    out.append(f"\n\n===== {p['title']} | symp {p['sympathy']} com {p['comments']} | {p['url']} =====")
    for b in p["blocks"]:
        t = b["t"]
        if t == "text":
            out.append(text_lines(b))
        elif t == "img":
            kind = f"{b['kind']} " if b.get("kind") and b["kind"] != "single" else ""
            cap = f" | {b['caption']}" if b.get("caption") else ""
            out.append(f"[IMG {kind}x{b['n']}{cap}]")
        elif t == "map":
            out.append("[MAP]")
        elif t == "quote":
            lay = f" {' '.join(b['layout'])}" if b.get("layout") else ""
            out.append(f"[QUOTE{lay}] " + b["text"].replace("\n", " / "))
        elif t == "hr":
            out.append("[HR]")
        elif t == "sticker":
            out.append(f"[STICKER {b['pack']}]" if b.get("pack") else "[STICKER]")
        else:
            out.append(f"[{t.upper()}] {b.get('text', '')}")
    out.append("TAGS: " + " ".join(p["tags"]))
open(dst, "w", encoding="utf-8").write("\n".join(out))
print("wrote", dst, len(posts), "posts")
