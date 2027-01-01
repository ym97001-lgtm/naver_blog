"""Turn post.md into a SmartEditor document, reusing the photos already uploaded in the user's draft.

Usage: python build.py <draft dir> [--check]
Reads  original.json, photos.json, place.json (for [지도]), blurred.json (optional), post.md
Writes result.json (the document write-draft.mjs saves as a NEW temp-saved post)

post.md:
  # 제목            next line = title
  # 태그            next line = #tag #tag ...
  # 미사용 사진     optional, e.g. "26.gif 비슷한 움짤" per line: left out on purpose
  # 본문            one line = one paragraph, blank line = blank paragraph
Blocks (alone on a line):
  [사진 03.jpg]  [사진 04.jpg 05.jpg]  (2-3 photos = side by side)  [영상 1]
  [지도] [구분선] [스티커 짱맛있어] (names: STICKERS) [인용구] ... [/인용구]
Inline marks: {메뉴:..} blue  {주의:..} red  {교통:..} green  {예약:..} orange  {형광:..} yellow
  {굵게:..} bold  {크게:..} fs19 bold  {머리:..} fs24 bold  {작게:..} fs13
"""
import copy
import json
import re
import sys
import uuid
from pathlib import Path

MAX_LINE = 38
STYLES = {
    "메뉴": {"bold": True, "fontColor": "#0076c8"},
    "주의": {"bold": True, "fontColor": "#f12f22"},
    "교통": {"bold": True, "fontColor": "#00a350"},
    "예약": {"bold": True, "fontColor": "#ff9c23"},
    "형광": {"bold": True, "backgroundColor": "#f4d400"},
    "굵게": {"bold": True},
    "크게": {"bold": True, "fontSizeCode": "fs19"},
    "머리": {"bold": True, "fontSizeCode": "fs24"},
    "작게": {"fontSizeCode": "fs13"},
}
# The bear pack used in the published posts, by the words drawn on each sticker.
# 내돈내산 may be used only when the user paid: never in a 체험단 (sponsored) post.
STICKER_PACK = "ogq_5e3bd7cbf8b23"
STICKERS = {"등장": 1, "오랜만": 2, "찰칵": 5, "짱맛있어": 6, "추천": 7, "하트": 9, "따봉": 10, "포옹": 12, "부끄": 14, "내돈내산": 20}
MARK = re.compile(r"\{(%s):([^{}]*)\}" % "|".join(STYLES))


def new_id():
    return "SE-" + str(uuid.uuid4())


def node(text, style=None):
    return {"id": new_id(), "value": text, "style": {**(style or {}), "@ctype": "nodeStyle"}, "@ctype": "textNode"}


def paragraph(line, align="center"):
    nodes, pos = [], 0
    for m in MARK.finditer(line):
        if m.start() > pos:
            nodes.append(node(line[pos:m.start()]))
        nodes.append(node(m.group(2), STYLES[m.group(1)]))
        pos = m.end()
    if pos < len(line) or not nodes:
        nodes.append(node(line[pos:]))
    return {"id": new_id(), "nodes": nodes, "style": {"align": align, "@ctype": "paragraphStyle"}, "@ctype": "paragraph"}


def strip(images):
    """Side-by-side photos: widths share the row so that all photos get the same height."""
    ratios = [im["originalWidth"] / im["originalHeight"] for im in images]
    for im, r in zip(images, ratios):
        im.update(widthPercentage=round(100 * r / sum(ratios), 2), contentMode="normal", align="center", represent=False)
    return {"id": new_id(), "layout": "default", "contentMode": "extend", "images": images, "@ctype": "imageStrip"}


def sections(text):
    parts = re.split(r"(?m)^# (제목|태그|미사용 사진|본문)[ \t]*\n", text)
    return {parts[i]: parts[i + 1] for i in range(1, len(parts), 2)}


class Builder:
    def __init__(self, folder):
        self.dir = Path(folder)
        self.load = lambda n: json.loads((self.dir / n).read_text(encoding="utf-8"))
        self.original = self.load("original.json")
        self.files = {p["id"]: p["file"] for p in self.load("photos.json")}
        blurred = self.load("blurred.json") if (self.dir / "blurred.json").exists() else {}
        self.images, self.videos = {}, []
        self.collect(self.original)
        for name, component in blurred.items():
            self.images[name] = component
        self.used, self.out, self.text = [], [], []

    def collect(self, o):
        if isinstance(o, dict):
            if o.get("@ctype") == "image":
                self.images[self.files[o["id"]]] = o
            elif o.get("@ctype") == "video":
                self.videos.append(o)
            o = list(o.values())
        if isinstance(o, list):
            for v in o:
                self.collect(v)

    def flush(self):
        if self.text:
            self.out.append({"id": new_id(), "layout": "default", "value": [paragraph(t) for t in self.text], "@ctype": "text"})
            self.text = []

    def photo(self, names):
        pics = []
        for n in names:
            if n not in self.images:
                raise SystemExit(f"no such photo: {n}")
            im = copy.deepcopy(self.images[n])
            im.update(id=new_id(), align="center", represent=False)
            self.used.append(n)
            pics.append(im)
        if len(pics) > 3:
            raise SystemExit(f"more than 3 photos side by side: {names}")
        return pics[0] if len(pics) == 1 else strip(pics)

    def block(self, kind, arg):
        if kind == "사진":
            return self.photo(arg.split())
        if kind == "영상":
            v = copy.deepcopy(self.videos[int(arg) - 1])
            v.update(id=new_id(), align="center")
            self.used.append(f"영상 {arg}")
            return v
        if kind == "지도":
            return {**self.load("place.json")["component"], "id": new_id()}
        if kind == "구분선":
            return {"id": new_id(), "layout": "default", "align": "center", "@ctype": "horizontalLine"}
        seq = STICKERS[arg]
        return {"id": new_id(), "layout": "default", "align": "center", "packCode": STICKER_PACK, "seq": seq, "format": "normal", "@ctype": "sticker",
                "thumbnail": {"src": f"https://storep-phinf.pstatic.net/{STICKER_PACK}/original_{seq}.png", "width": 370, "height": 320, "@ctype": "thumbnail"}}

    def body(self, text):
        quote = None
        for line in text.strip("\n").split("\n"):
            line = line.rstrip()
            m = re.fullmatch(r"\[(사진|영상|지도|구분선|스티커)(?: (.+))?\]", line)
            if line == "[인용구]":
                self.flush()
                quote = []
            elif line == "[/인용구]":
                self.out.append({"id": new_id(), "layout": "quotation_line", "value": [paragraph(q, "left") for q in quote], "source": None, "@ctype": "quotation"})
                quote = None
            elif quote is not None:
                quote.append(line)
            elif m:
                self.flush()
                self.out.append(self.block(m.group(1), m.group(2)))
            else:
                self.text.append(line)
        self.flush()


def check(b, parts):
    """Hard errors stop the build; notes are printed for the self-check in the skill."""
    errors, notes = [], []
    body = parts["본문"]
    plain = MARK.sub(r"\2", body)
    skipped = [l.split()[0] if not l.startswith("영상") else " ".join(l.split()[:2]) for l in parts.get("미사용 사진", "").split("\n") if l.strip()]
    every = list(b.images) + [f"영상 {i + 1}" for i in range(len(b.videos))]
    missing = [n for n in every if n not in b.used and n not in skipped]
    if missing:
        errors.append(f"photos neither used nor listed under 미사용 사진: {missing}")
    for l in plain.split("\n"):
        if len(l) > MAX_LINE and not l.startswith(("[", "서울", "경기")):
            errors.append(f"line over {MAX_LINE} chars ({len(l)}): {l}")
    if re.search(r"\{[^}\n]*$|\{(?!%s)" % "|".join(STYLES), body, re.M):
        errors.append("unclosed or unknown {mark:}")
    first = next((c for c in b.out if c["@ctype"] in ("image", "imageStrip", "video")), None)
    lines = [l for l in plain.split("\n") if l and not l.startswith("[")]
    emoji = len(re.findall(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]", plain))
    notes.append(f"chars {sum(map(len, lines))}, lines {len(lines)}, photos used {len(b.used)}/{len(every)}, emoji {emoji}, ㅎㅎ {len(re.findall('ㅎㅎ+', plain))}, "
                 f"되묻기 {len(re.findall(r'[~?]*[?]', plain))}, first picture {first and first['@ctype']}")
    run = 0
    for c in b.out:
        run = run + 1 if c["@ctype"] in ("image", "imageStrip", "video") else 0
        if run >= 3:
            notes.append("3 picture blocks in a row without text")
    notes += [f"to confirm: {l}" for l in plain.split("\n") if "[확인 필요]" in l]
    twice = {n for n in b.used if b.used.count(n) > 1}
    if twice:
        notes.append(f"used twice (fine only for the picture after the divider): {sorted(twice)}")
    return errors, notes


def main():
    b = Builder(sys.argv[1])
    parts = sections((b.dir / "post.md").read_text(encoding="utf-8").replace("\r\n", "\n"))
    b.body(parts["본문"])
    errors, notes = check(b, parts)
    print(*notes, sep="\n")
    if errors:
        raise SystemExit("ERRORS\n" + "\n".join(errors))
    if "--check" in sys.argv:
        return
    for c in b.out:  # the first food picture is the cover
        if c["@ctype"] in ("image", "imageStrip"):
            (c if c["@ctype"] == "image" else c["images"][0])["represent"] = True
            break
    title = copy.deepcopy(next(c for c in b.original["document"]["components"] if c["@ctype"] == "documentTitle"))
    title.update(id=new_id(), title=[paragraph(parts["제목"].strip(), "left")])
    tags = [t.lstrip("#") for t in parts.get("태그", "").split()]
    result = {"title": parts["제목"].strip(), "tags": tags, "components": [title, *b.out]}
    (b.dir / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print("built", len(b.out), "blocks")


if __name__ == "__main__":
    main()
