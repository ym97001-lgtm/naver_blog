"""Inputs for export-xlsx.py: who applied, applied time, nearest station, visit days and hours.

All data files are git-ignored and live in analysis/campaigns/ (see docs/systems/04-campaign-dashboard.md).
"""
import csv
import glob
import json
import os
import re
from datetime import datetime
from math import asin, cos, radians, sin, sqrt
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
A = os.path.join(ROOT, "analysis", "campaigns")


def latest(pattern):
    files = sorted(glob.glob(os.path.join(A, pattern)))
    return files[-1] if files else None


def read_tsv(path, header=True):
    if not path or not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        rows = list(csv.reader(f, delimiter="\t"))
    return rows[1:] if header else rows


def to_date(s):
    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%d"):
        try:
            return datetime.strptime(s or "", fmt)
        except ValueError:
            pass
    return None


def tsv_map(name, width=2):
    return {(r[0], r[1]) if width == 3 else r[0]: (r[2] if width == 3 else r[1:])
            for r in read_tsv(os.path.join(A, name)) if len(r) >= width}


def load():
    j = lambda p: json.load(open(p, encoding="utf-8"))
    applied = j(os.path.join(A, "claude-applied.json"))
    details = j(os.path.join(A, "details-gangnam.json"))
    details.update(j(os.path.join(A, "details-reviewplace.json")))
    picked = set()
    for k, v in applied.items():
        if k.startswith("userPicked") and isinstance(v, dict):
            picked.update(str(x) for x in v.get("ids", []))
    return {
        "data": j(os.path.join(ROOT, "web", "data", "campaigns.json")),
        "claude": {(i.get("site"), str(i.get("id"))): i for i in applied.get("items", [])},
        "picked": picked,
        "gn_at": {r[0]: r[1] for r in read_tsv(latest("gn-applied-at-*.tsv"), header=False) if len(r) > 1},
        "rn": {r[0]: r for r in read_tsv(latest("rn-mycampaigns-*.tsv")) if r},
        "types": {r[0]: r[1:] for r in read_tsv(os.path.join(A, "shop-types.tsv")) if r},
        "details": details,
        "visit_notes": tsv_map("visit-times.tsv", 3),          # (site, id) -> text from the site's own fields
        "map_hours": {r[0]: r[1:] for r in read_tsv(os.path.join(A, "map-hours.tsv")) if len(r) > 2},
        "schedule_fix": {r[0]: r[1:] for r in read_tsv(os.path.join(A, "visit-schedule.tsv")) if len(r) > 1},
        "near": {r[0]: r[1] for r in read_tsv(os.path.join(A, "near-station.tsv")) if len(r) > 1},
        "cancelled": read_tsv(os.path.join(A, "cancelled.tsv")),
        "stations": j(os.path.join(A, "stations.json")),
    }


def who_of(src, site, cid):
    it = src["claude"].get((site, cid))
    if cid in src["picked"] or (it and it.get("note") == "사용자 지정"):
        return "사용자 지정(Claude 대리)", it
    return ("Claude", it) if it else ("사용자", None)


def map_link(src, site, cid, name, region):
    place = (src["details"].get(cid) or {}).get("placeUrl") if site == "gangnam" else None
    return place or "https://map.naver.com/p/search/" + quote(f"{name} {region or ''}".strip())


def nearest_station(src, c, keywords, cid):
    """'성수역 220m' from the campaign position; else a hand-checked value; else a station named in keywords/name."""
    lat, lng = c.get("lat"), c.get("lng")
    if lat and lng:
        best = None
        for name, (a, b) in src["stations"].items():
            x = sin(radians(a - lat) / 2) ** 2 + cos(radians(lat)) * cos(radians(a)) * sin(radians(b - lng) / 2) ** 2
            d = 2 * 6371000 * asin(sqrt(x))
            if best is None or d < best[1]:
                best = (name, d)
        mark = "" if c.get("geoExact", True) else "~"
        return f"{best[0]}역 {mark}{round(best[1] / 10) * 10}m"
    if src["near"].get(cid):
        return src["near"][cid]
    for text in (keywords or "", c.get("name") or ""):
        for name in sorted(src["stations"], key=len, reverse=True):
            if len(name) > 1 and name not in ("서울", "신천", "중동") and name in text:
                return f"{name}역 (키워드·상호 기준)"
    return ""


TIME = re.compile(r"(평일|주말|토요일|일요일|공휴일|[월화수목금토일]\s*[~\-]\s*[월화수목금토일]|[월화수목금토일]요일"
                  r"|\d{1,2}\s*시|\d{1,2}:\d\d|런치|디너|점심|저녁|휴무|브레이크|가능 일정|가능시간|체험\s*가능|방문\s*가능|불가)")
NOISE = re.compile(r"(예약필수|당일\s*예약|웨이팅|노키즈|애견|초과비용|선정 후|취소|키워드|사진|포스팅|리뷰 ?작성|콘텐츠|유지 기간"
                   r"|문자|연락|인원|최대|대리|주차|중복|포장|테이크아웃|메뉴|선택|주문|연장|기한|지각|\d인|외에)")


def guide_visit_text(src, site, cid):
    """The guide's day/hour lines joined by ' / ' ('' when the guide says nothing)."""
    if (site, cid) in src["visit_notes"]:
        return src["visit_notes"][(site, cid)]
    if site == "reviewnote":
        return ""
    v = src["details"].get(cid) or {}
    lines = []
    for line in (v.get("visitRules") or []) + (v.get("guide") or []):
        line = re.sub(r"^(?:[\s★☆※✔️✅·\-]+|\d+\.\s+)+", "", line).strip()
        if TIME.search(line) and not NOISE.search(line) and line not in lines and len(line) < 90:
            lines.append(line)
    lines = [l for l in lines if not any(l != o and o.endswith(l) for o in lines)]
    return " / ".join(lines)


def visit_source(src, site, cid):
    """(text, label): the guide when it gives days/hours, otherwise the map's opening hours."""
    text = guide_visit_text(src, site, cid)
    if text:
        return text, "가이드"
    hours = src["map_hours"].get(cid)
    if hours and hours[1]:
        return hours[1], f"영업시간(카카오맵: {hours[0]})"
    return "", "확인 필요"
