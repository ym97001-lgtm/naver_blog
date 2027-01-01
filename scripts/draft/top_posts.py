"""Numbers and outlines of the posts research.mjs saved. Usage: python top_posts.py <json>... [--text]"""
import json
import sys

files = [a for a in sys.argv[1:] if not a.startswith("--")]
for f in files:
    d = json.load(open(f, encoding="utf-8"))
    print("=====", d["query"])
    for p in d["posts"]:
        o = p["outline"]
        pics = [x for x in o if x["t"] in ("image", "imageStrip", "imageGroup", "video")]
        n = lambda *t: sum(x["t"] in t for x in o)
        clean = lambda x: x.get("x", "").replace("\n", " ").replace("\u200b", "")
        heads = [clean(x)[:45] for x in o if x["t"] in ("quotation", "sectionTitle")]
        print(f"[{p['rank']}위] {p['title']} | 협찬 {p['sponsored']} 인플 {p['influencer']} 방문 {p.get('home')} 댓글 {p['comments']} | "
              f"글자 {p['chars']} 사진 {sum(x.get('n') or 0 for x in pics)} 움짤 {sum(x.get('gif') or 0 for x in pics)} 영상 {n('video')} 묶음 {n('imageStrip', 'imageGroup')} "
              f"소제목 {len(heads)} 지도 {n('placesMap')} 첫블록 {[x['t'] for x in o[:5]]}")
        if "--text" in sys.argv:
            print("   ", " / ".join(clean(x) for x in o if x.get("x"))[:1900])
        else:
            print("    도입:", next((clean(x)[:200] for x in o if x["t"] == "text" and len(clean(x)) > 20), ""))
            print("    소제목:", heads[:10])
