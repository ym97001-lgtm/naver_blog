"""Print a draft's components in order: text, photo file, place, video. Usage: python outline.py <draft dir> [json name]"""
import json
import sys
from pathlib import Path

d = Path(sys.argv[1])
doc = json.loads((d / (sys.argv[2] if len(sys.argv) > 2 else "original.json")).read_text(encoding="utf-8"))
files = {p["id"]: p["file"] for p in json.loads((d / "photos.json").read_text(encoding="utf-8"))}


def lines(paragraphs):
    return ["".join(n.get("value", "") for n in p.get("nodes") or []) for p in paragraphs or []]


for i, c in enumerate(doc["document"]["components"]):
    t = c["@ctype"]
    if t == "documentTitle":
        print(i, "TITLE", lines(c["title"]))
    elif t in ("text", "quotation"):
        print(i, t.upper(), c.get("layout"), *lines(c["value"]), sep="\n    ")
    elif t == "image":
        print(i, "PHOTO", files.get(c["id"]), f'{c["originalWidth"]}x{c["originalHeight"]}', "(대표)" if c.get("represent") else "", "caption" if c.get("caption") else "")
    elif t in ("imageGroup", "imageStrip"):
        print(i, t.upper(), c.get("layout"), [files.get(x["id"]) for x in c.get("images", [])])
    else:
        print(i, t, json.dumps({k: v for k, v in c.items() if k not in ("id", "@ctype")}, ensure_ascii=False)[:700])
