"""Turn post.md into a SmartEditor document, reusing the photos already uploaded in the user's draft.

Usage: python build.py <draft dir> [--check]
Reads  original.json, photos.json, place.json (for [지도]), blurred.json (optional), campaign.json (체험단 only), post.md
Writes result.json (the document write-draft.mjs saves as a NEW temp-saved post)

post.md:
  # 제목            next line = title
  # 태그            next line = #tag #tag ...
  # 미사용 사진     optional, e.g. "26.gif 비슷한 움짤" per line: left out on purpose
  # 본문            one line = one paragraph, blank line = blank paragraph
Blocks (alone on a line):
  [사진 03.jpg]  [사진 04.jpg 05.jpg]  (2-3 photos = side by side)
  [사진 video01.gif] the draft's 1st video as a GIF (video_gif.py). [영상 1] only where the campaign site requires a video
  [배너] the campaign's own sponsor banner, first block of a 체험단 post (campaign.json)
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
EMOJI = re.compile(r"[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F]")
# Praise words that add up to an advertisement when they pile up
PRAISE = re.compile(r"완전|대박|최고|강추|왕추천|무조건|인생 ?맛집|찐맛집|미쳤|엄[~]*청|너무|정말|진짜")
# The blocks the user always writes the same way; photos of the ordered dishes come right under the menu box (15 published posts, fixed 2027-01-01)
INFO_BLOCK = re.compile(r"^\{머리:📌 위치\}\n[^\n{\[]+\n(?:[^\n{\[]+\n)?\n\{머리:📌 영업시간\}\n(?:[^\n{\[]+\n)+\{주의:[^\n]+\}\n\n?\[지도\]\n\{교통:[^\n]+\}", re.M)
MENU_BOX = re.compile(r"^(?:\[사진 [^\n]+\]|[^\n\[]+)\n\[인용구\]\n\{굵게:[^\n]+\}\n(?:[^\n\[]+\n)*\[/인용구\]\n+\[사진 [^\n]+\]", re.M)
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
        if (self.dir / "videos.json").exists():  # uploaded by upload-video.mjs, numbered after the draft's own
            self.videos += self.load("videos.json")
        for name, component in blurred.items():
            self.images[name] = component
        self.campaign = self.load("campaign.json") if (self.dir / "campaign.json").exists() else None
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
        if kind == "배너":  # the site counts the review through this address: never re-upload the picture
            return {"id": new_id(), "layout": "default", "align": "center", "src": self.campaign["banner"], "internalResource": False, "represent": False,
                    "domain": "https://blogfiles.pstatic.net", "fileSize": 0, "width": 86, "widthPercentage": 0, "height": 35, "originalWidth": 86, "originalHeight": 35,
                    "caption": None, "format": "normal", "displayFormat": "normal", "imageLoaded": False, "mediaTags": [], "contentMode": "normal",
                    "origin": {"srcFrom": "", "@ctype": "imageOrigin"}, "ai": False, "@ctype": "image"}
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
            m = re.fullmatch(r"\[(배너|사진|영상|지도|구분선|스티커)(?: (.+))?\]", line)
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


def check_campaign(b, parts, plain):
    """What the 체험단 page asks of the post. Each line: met or not, rule, what the post has."""
    c, title, blocks = b.campaign, parts["제목"].strip(), b.out
    photos = {u for u in b.used if not u.startswith("영상")}
    text = "".join(l for l in plain.split("\n") if not l.startswith("["))
    last_map = max((i for i, x in enumerate(blocks) if x["@ctype"] == "placesMap"), default=-1)
    words = c["keywords"] + ([c["ownKeyword"]] if c.get("ownKeyword") else [])
    # Only real sentences count: a hashtag line or a list of keywords is stuffing, not writing (user, 2027-01-01)
    said = [l for l in plain.split("\n") if l and not l.startswith("[") and "#" not in l]
    # A keyword inside a longer one (옥수동중식 in 옥수동중식맛집) counts only where it stands alone
    def hits(line):
        found = {}
        for w in sorted(set(words), key=len, reverse=True):
            found[w] = line.count(w)
            line = line.replace(w, "\0")
        return found
    counts = {w: sum(hits(l)[w] for l in said) for w in words}
    crowded = [l for l in said if sum(hits(l)[w] > 0 for w in c["keywords"]) > 1]
    forced = [l for l in said if any(w in l for w in words) and re.search(r"검색해서|찾아서|찾으시면|찾으시는 분들은|참고", l)]
    if forced:
        print("억지 키워드 문장 (사용자가 지우는 말투, 정보나 이유로 바꾼다):", forced)
    rows_kw = (not crowded and not any("#" in l for l in plain.split("\n")), "키워드를 한 줄에 몰거나 본문에 해시태그로 나열하지 않음", str(crowded) if crowded else "")
    rows = [
        (sum(w in title for w in c["keywords"]) >= c["titleTimes"], f"제목에 키워드 {c['titleTimes']}회", title),
        (min(counts.values()) >= c["bodyTimes"], f"본문 문장에 키워드마다 {c['bodyTimes']}회 (해시태그 빼고)", str(counts)),
        rows_kw,
        (len(photos) >= c["minPhotos"], f"사진 {c['minPhotos']}장", f"{len(photos)}장"),
        (len(text.replace(" ", "")) >= c["minChars"], f"글자 {c['minChars']}자", f"공백 빼고 {len(text.replace(' ', ''))}자"),
        (0 <= last_map < len(blocks) * 0.3, "위쪽에 지도 (사용자 규칙)", f"{last_map + 1}/{len(blocks)}번째 블록"),
        ("내돈내산" not in plain + parts.get("태그", ""), "내돈내산 표현 없음", ""),
    ]
    if c.get("banner"):
        there = blocks[0].get("src") == c["banner"]
        rows.insert(0, (there, "스폰서 배너가 본문 맨 위", "있음" if there else "없음"))
    else:
        out_note = "협찬 표시: 이 캠페인은 배너 주소가 없다. 표시 방법을 사용자에게 확인한다"
        rows.append((any(w in plain for w in ("협찬", "제공받")), out_note, ""))
    # what the shop wants said about it: [{"name": "브루잉 커피", "any": ["브루잉"]}], words that count as mentioning it
    for f in c.get("features", []):
        hit = [w for w in f["any"] if w in text]
        rows.append((bool(hit), f"가게 특징: {f['name']}", ", ".join(hit)))
    out = [f"{'OK  ' if ok else 'MISS'} {rule} {have}".rstrip() for ok, rule, have in rows]
    # the user's own style wins over these two; still reported, because the shop asked for them
    if c["mapAtBottom"]:
        out.append("OWN  업체는 아래쪽 지도를 원하지만 위쪽에 둔다")
    if c["video"] and not any(u.startswith("영상") for u in b.used):
        out.append("OWN  업체는 동영상을 원하지만 넣지 않는다")
    return out


def check_notes(b, plain):
    """notes.json: what each photo really shows, and what other blogs about the shop added (user, 2027-01-03).
    { "photos": {"01.jpg": "what is in focus"},
      "facts": [{"fact": "", "sources": ["blogId/logNo"], "line": "the sentence in the post"} or {..., "skip": "why not"}] }"""
    if not (b.dir / "notes.json").exists():
        return ["notes.json is missing: look at every photo and read other blogs about the shop first (skill 1)"]
    n, errors = b.load("notes.json"), []
    unseen = sorted({u for u in b.used if not u.startswith("영상") and not n.get("photos", {}).get(u)})
    if unseen:
        errors.append(f"photos placed without a note of what they show: {unseen}")
    read = {p["key"] for p in b.load("blogs.json")["posts"]} if (b.dir / "blogs.json").exists() else set()
    facts = n.get("facts", [])
    if not read:
        errors.append("blogs.json is missing or empty: run research.mjs for this shop")
    for f in facts:
        if not f.get("sources") or not set(f["sources"]) <= read | {"place", "photo"}:
            errors.append(f"fact without a post that was read: {f['fact']}")
        if not f.get("skip") and (not f.get("line") or f["line"] not in plain):
            errors.append(f"fact is not in the post: {f['fact']}")
    if read and not any(f.get("line") and set(f["sources"]) & read for f in facts):
        errors.append("nothing from other blogs was added to the post")
    # photo | what it shows | the text under it: read this side by side before saving
    blocks, rows = re.split(r"(?m)^(\[사진 [^\n]+\])\n", plain), []
    for head, text in zip(blocks[1::2], blocks[2::2]):
        seen = " / ".join(f"{p}: {n.get('photos', {}).get(p, '')}" for p in head[4:-1].split())
        rows.append(f"## {seen}\n{text.strip()}\n")
    (b.dir / "check").mkdir(exist_ok=True)
    (b.dir / "check" / "match.md").write_text("\n".join(rows), encoding="utf-8")
    return errors


def check(b, parts):
    """Hard errors stop the build; notes are printed for the self-check in the skill."""
    errors, notes = [], []
    body = parts["본문"]
    plain = MARK.sub(r"\2", body)
    skipped = [l.split()[0] if not l.startswith("영상") else " ".join(l.split()[:2]) for l in parts.get("미사용 사진", "").split("\n") if l.strip()]
    every = list(b.images) + [f"영상 {i + 1}" for i in range(len(b.videos))]
    # A video counts as handled when its GIF is placed (user, 2027-01-02: every attached video becomes a GIF)
    as_gif = {f"영상 {i + 1}" for i in range(len(b.videos)) if f"video{i + 1:02d}.gif" in b.used}
    missing = [n for n in every if n not in b.used and n not in skipped and n not in as_gif]
    no_gif = [n for n in missing if n.startswith("영상")]
    if no_gif:
        errors.append(f"videos not turned into GIFs (video_gif.py): {no_gif}")
        missing = [n for n in missing if n not in no_gif]
    if any(n.startswith("영상") for n in b.used) and not (b.campaign or {}).get("video"):
        errors.append("a video is placed but no campaign asks for one: use its GIF")
    if missing:
        errors.append(f"photos neither used nor listed under 미사용 사진: {missing}")
    for l in plain.split("\n"):
        if len(l) > MAX_LINE and not l.startswith(("[", "서울", "경기")):
            errors.append(f"line over {MAX_LINE} chars ({len(l)}): {l}")
    if re.search(r"\{[^}\n]*$|\{(?!%s)" % "|".join(STYLES), body, re.M):
        errors.append("unclosed or unknown {mark:}")
    first = next((c for c in b.out if c.get("internalResource", True) and c["@ctype"] in ("image", "imageStrip", "video")), None)
    lines = [l for l in plain.split("\n") if l and not l.startswith("[")]
    emoji = EMOJI.findall(parts["제목"] + re.sub(r"(?m)^📌 (위치|영업시간)$", "", plain))
    if not INFO_BLOCK.search(body):
        errors.append("위치·영업시간 block is not in the user's fixed form (docs/post-template-food.md)")
    if not MENU_BOX.search(body):
        errors.append("주문한 메뉴 box is not in the user's fixed form (docs/post-template-food.md)")
    if re.search(r"\{머리:(?!📌 (?:위치|영업시간)\})", body):
        errors.append("large headings are only for 📌 위치 and 📌 영업시간")
    if emoji:
        errors.append(f"emoji are not used (2027-01-01 rule): {emoji}")
    praise = PRAISE.findall(plain)
    notes.append(f"chars {sum(map(len, lines))}, lines {len(lines)}, photos used {len(b.used)}/{len(every)}, praise words {len(praise)} {sorted(set(praise))}, stickers {sum(c['@ctype'] == 'sticker' for c in b.out)}, ㅎㅎ {len(re.findall('ㅎㅎ+', plain))}, "
                 f"되묻기 {len(re.findall(r'[~?]*[?]', plain))}, first picture {first and first['@ctype']}")
    run = 0
    for c in b.out:
        run = run + 1 if c.get("internalResource", True) and c["@ctype"] in ("image", "imageStrip", "video") else 0
        if run >= 3:
            notes.append("3 picture blocks in a row without text")
    notes += [f"to confirm: {l}" for l in plain.split("\n") if "[확인 필요" in l]
    errors += check_notes(b, plain)
    twice = {n for n in b.used if b.used.count(n) > 1}
    if twice:
        notes.append(f"used twice (fine only for the picture after the divider): {sorted(twice)}")
    if b.campaign:
        notes += ["체험단 조건 " + c_row for c_row in check_campaign(b, parts, plain)]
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
        if c["@ctype"] in ("image", "imageStrip") and c.get("internalResource", True):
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
