"""Dump posts-full.json as a readable markdown file in document order.

Usage: python -I -X utf8 scripts/analyze/dump.py analysis/posts-full.json analysis/posts-dump.md
"""
import json
import sys

src, dst = sys.argv[1], sys.argv[2]
posts = json.load(open(src, encoding="utf-8"))
out = []
for p in posts:
    out.append(f"\n\n===== {p['title']} | symp {p['sympathy']} com {p['comments']} | {p['url']} =====")
    for b in p["blocks"]:
        t = b["t"]
        if t == "text":
            out.append("\n".join(x if x else "·" for x in b["paras"]))
        elif t == "img":
            out.append(f"[IMG x{b['n']}]")
        elif t == "map":
            out.append("[MAP]")
        elif t == "quote":
            out.append("[QUOTE] " + b["text"].replace("\n", " / "))
        elif t == "hr":
            out.append("[HR]")
        elif t == "sticker":
            out.append("[STICKER]")
        else:
            out.append(f"[{t.upper()}] {b.get('text', '')}")
    out.append("TAGS: " + " ".join(p["tags"]))
open(dst, "w", encoding="utf-8").write("\n".join(out))
print("wrote", dst, len(posts), "posts")
