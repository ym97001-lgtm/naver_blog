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
    print(f"  {k}: median={st.median(vals)} min={min(vals)} max={max(vals)}")
print("\nENDINGS:", endings.most_common(15))
print("\nOPENERS:", openers.most_common(5))
print("\nCLOSERS:", closers.most_common(15))
print("\nBLOCK TYPES:", Counter(b["t"] for p in posts for b in p["blocks"]).most_common())
print("\nALL TAGS:")
for p in posts:
    print(" ", p["tags"])
