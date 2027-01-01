"""Show what the user changed by hand in a post we wrote.

Usage: python edits.py <draft dir> [...]
Compares result.json (what we saved) with live.json (read-live.mjs) line by line.
Prints '-' what the user removed or replaced and '+' what they wrote instead, with one line of context.
"""
import difflib
import json
import sys
from pathlib import Path

COLORS = {"#0076c8": "메뉴", "#f12f22": "주의", "#00a350": "교통", "#ff9c23": "예약"}


def mark(node):
    style, text = node.get("style") or {}, node.get("value", "")
    name = COLORS.get(style.get("fontColor")) or ("형광" if style.get("backgroundColor") else "")
    size = style.get("fontSizeCode", "")
    name = name or {"fs19": "크게", "fs24": "머리", "fs13": "작게"}.get(size) or ("굵게" if style.get("bold") else "")
    return f"{{{name}:{text}}}" if name and text.strip() else text


def photo(image):
    return image.get("fileName") or image.get("src", "")[-40:]


def lines(components):
    out = []
    for c in components:
        kind = c["@ctype"]
        if kind in ("text", "quotation", "documentTitle"):
            paragraphs = c["title"] if kind == "documentTitle" else c["value"]
            rows = ["".join(mark(n) for n in p.get("nodes", [])).strip() for p in paragraphs or []]
            prefix = {"quotation": "[인용구] ", "documentTitle": "[제목] "}.get(kind, "")
            out += [prefix + r for r in rows if r]
        elif kind == "image":
            out.append(f"[사진 {photo(c)}]")
        elif kind in ("imageStrip", "imageGroup"):
            out.append("[사진 " + " ".join(photo(i) for i in c["images"]) + "]")
        elif kind == "sticker":
            out.append(f"[스티커 {c.get('packCode')}-{c.get('seq')}]")
        else:
            out.append(f"[{kind}]")
    return out


def main():
    for folder in map(Path, sys.argv[1:]):
        load = lambda n: json.loads((folder / n).read_text(encoding="utf-8"))
        live = load("live.json")
        ours, theirs = lines(load("result.json")["components"]), lines(live["document"]["components"])
        diff = [d for d in difflib.unified_diff(ours, theirs, lineterm="", n=1)][2:]
        print(f"## {folder.name} ({live['from']} {live['logNo']}): " + (f"{sum(d[0] in '+-' for d in diff)} changed lines" if diff else "no change by the user"))
        print(*diff, sep="\n")


if __name__ == "__main__":
    main()
