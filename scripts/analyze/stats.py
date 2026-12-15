"""Structure and style statistics over analysis/posts-full.json.

Usage: python -I -X utf8 scripts/analyze/stats.py analysis/posts-full.json
"""
import json
import re
import statistics as st
import sys
from collections import Counter

path = sys.argv[1]
posts = json.load(open(path, encoding="utf-8"))


def paras(post):
    out = []
    for b in post["blocks"]:
        if b["t"] == "text":
            out += [x for x in b["paras"] if x]
    return out


def quotes(post):
    return "\n".join(b["text"] for b in post["blocks"] if b["t"] == "quote")


EMOJI = re.compile(r"[\U0001F300-\U0001FAFF☀-➿❤️]")
KAOMOJI = re.compile(r"[\(（][^\)）]{1,12}[\)）]")
PRICE = re.compile(r"\d{1,3}(?:,\d{3})+\s*원|\d+원")
ASK = re.compile(r"(나요|죠|시죠|겠죠|아시죠)[~\s]*\?")
ENDING = re.compile(r"(니다|어요|아요|데요|구요|죠|세요|네요|답니다|거든요|요|다|ㅎㅎ|ㅋ|~|!|\?|\.)[^가-힣]*$")

rows = []
endings = Counter()
openers = Counter()
closers = Counter()
for p in posts:
    ps = paras(p)
    text = "\n".join(ps)
    imgs = sum(b["n"] for b in p["blocks"] if b["t"] == "img")
    map_pos = next((i for i, b in enumerate(p["blocks"]) if b["t"] == "map"), None)
    plen = [len(x) for x in ps] or [0]
    rows.append(dict(
        title=p["title"], tlen=len(p["title"]), imgs=imgs,
        maps=sum(1 for b in p["blocks"] if b["t"] == "map"), map_pos=map_pos,
        nblocks=len(p["blocks"]), paras=len(ps), chars=len(text),
        plen_med=st.median(plen), plen_max=max(plen),
        tags=len(p["tags"]), symp=p["sympathy"], com=p["comments"],
        prices=len(PRICE.findall(text + "\n" + quotes(p))),
        emoji=len(EMOJI.findall(text)), kao=len(KAOMOJI.findall(text)),
        pin=text.count("📌"), ask=len(ASK.findall(text)), tilde=text.count("~"), hh=text.count("ㅎ"),
        quotes=sum(1 for b in p["blocks"] if b["t"] == "quote"),
    ))
    for x in ps:
        m = ENDING.search(x)
        if m:
            endings[m.group(1)] += 1
    if ps:
        openers[ps[0][:14]] += 1
        closers[ps[-1][:30]] += 1

keys = ["tlen", "imgs", "maps", "map_pos", "nblocks", "paras", "chars", "plen_med", "plen_max",
        "tags", "symp", "com", "prices", "quotes", "emoji", "kao", "pin", "ask", "tilde", "hh"]
print("title | " + " | ".join(keys))
for r in rows:
    print(r["title"][:28], "|", " | ".join(str(r[k]) for k in keys))
print("\nMEDIANS:")
for k in keys:
    vals = [r[k] for r in rows if r[k] is not None]
    if not vals:
        print(f"  {k}: none")
        continue
    print(f"  {k}: median={st.median(vals)} min={min(vals)} max={max(vals)}")
print("\nENDINGS:", endings.most_common(15))
print("\nOPENERS:", openers.most_common(5))
print("\nCLOSERS:", closers.most_common(15))
print("\nBLOCK TYPES:", Counter(b["t"] for p in posts for b in p["blocks"]).most_common())
print("\nALL TAGS:")
for p in posts:
    print(" ", p["tags"])


# Formatting and photo layout. Crawls before 2026-12-15 have no fmt/kind fields:
# then this section says so instead of printing zeros.
def formatting(posts):
    text_fmt = [(x, f) for p in posts for b in p["blocks"] if b["t"] == "text"
                for x, f in zip(b["paras"], b.get("fmt", [])) if x]
    if not text_fmt:
        print("\nFORMATTING: no formatting fields in this crawl (re-run fetch-posts.mjs)")
        return
    n = len(text_fmt)
    align = Counter(f["align"] for _, f in text_fmt)
    print(f"\nFORMATTING ({n} non-empty text paragraphs):")
    print("  align:", {k: f"{v} ({v * 100 // n}%)" for k, v in align.most_common()})
    print("  font size:", Counter(s for _, f in text_fmt for s in f.get("fs", ["default"])).most_common())
    print("  font family:", Counter(s for _, f in text_fmt for s in f.get("ff", ["default"])).most_common())
    print("  color:", Counter(c for _, f in text_fmt for c in f.get("color", [])).most_common(10))
    print("  background:", Counter(c for _, f in text_fmt for c in f.get("bg", [])).most_common(10))
    for key in ("bold", "italic", "underline", "strike"):
        hits = [x for x, f in text_fmt if f.get(key)]
        print(f"  {key}: {len(hits)} paras", [h[:30] for h in hits[:8]])
    big = [(x, f["fs"]) for x, f in text_fmt if any(s not in ("fs15", "fs16") for s in f.get("fs", []))]
    print("  non-body font size examples:", [(x[:25], s) for x, s in big[:12]])
    print("  colored text examples:", [(x[:25], f["color"]) for x, f in text_fmt if f.get("color")][:12])

    print("  quote layouts:", Counter(" ".join(b.get("layout", [])) or "?" for p in posts for b in p["blocks"] if b["t"] == "quote").most_common())
    print("  hr layouts:", Counter(" ".join(b.get("layout", [])) or "?" for p in posts for b in p["blocks"] if b["t"] == "hr").most_common())
    print("  sticker packs:", Counter(b.get("pack") or "?" for p in posts for b in p["blocks"] if b["t"] == "sticker").most_common())

    imgs = [b for p in posts for b in p["blocks"] if b["t"] == "img"]
    print("\nPHOTO LAYOUT:")
    print("  kind x photos:", Counter(f"{b.get('kind', '?')} x{b['n']}" for b in imgs).most_common())
    print("  layouts:", Counter(" ".join(b.get("layout", [])) or "?" for b in imgs).most_common())
    ratios = Counter()
    for b in imgs:
        for s in b.get("sizes") or []:
            if s:
                w, h = s
                ratios["portrait" if h > w * 1.1 else "landscape" if w > h * 1.1 else "square"] += 1
    print("  orientation:", ratios.most_common())
    print("  captions:", [b["caption"][:40] for b in imgs if b.get("caption")])


formatting(posts)
