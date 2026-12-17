"""Build the campaign list workbook the user filters and edits.

    python -I -X utf8 scripts/campaigns/export-xlsx.py

Reads web/data/campaigns.json plus the git-ignored files in analysis/campaigns/
(claude-applied.json, gn-applied-at-*.tsv, rn-mycampaigns-*.tsv, shop-types.tsv,
cancelled.tsv, details-gangnam.json) and writes analysis/campaigns/체험단-신청내역.xlsx.
The 상태 column is a 신청/선정/취소 dropdown; rows the user switches to 취소 are
cancelled by scripts/campaigns/read-cancel-xlsx.py (see docs/systems/04-campaign-dashboard.md).
"""
import csv
import glob
import json
import os
from datetime import date, datetime
from urllib.parse import quote

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
A = os.path.join(ROOT, "analysis", "campaigns")
OUT = os.path.join(A, "체험단-신청내역.xlsx")
SITE = {"gangnam": "강남맛집", "reviewnote": "리뷰노트", "reviewplace": "리뷰플레이스"}
HEAD = ["사이트", "id", "상태", "가게", "종류", "주력 메뉴", "지역", "제공 내용", "신청일", "신청 시작일",
        "시작일부터(일)", "발표일", "리뷰 기간", "신청한 사람", "네이버 지도"]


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
    if not s:
        return None
    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            pass
    return None


def load():
    data = json.load(open(os.path.join(ROOT, "web", "data", "campaigns.json"), encoding="utf-8"))
    applied = json.load(open(os.path.join(A, "claude-applied.json"), encoding="utf-8"))
    claude = {(i.get("site"), str(i.get("id"))): i for i in applied.get("items", [])}
    picked = set()
    for k, v in applied.items():
        if k.startswith("userPicked") and isinstance(v, dict):
            picked.update(str(x) for x in v.get("ids", []))
    gn_at = {r[0]: r[1] for r in read_tsv(latest("gn-applied-at-*.tsv"), header=False) if len(r) > 1}
    rn = {r[0]: r for r in read_tsv(latest("rn-mycampaigns-*.tsv")) if r}
    types = {r[0]: r[1:] for r in read_tsv(os.path.join(A, "shop-types.tsv")) if r}
    details = json.load(open(os.path.join(A, "details-gangnam.json"), encoding="utf-8"))
    cancelled = read_tsv(os.path.join(A, "cancelled.tsv"))
    return data, claude, picked, gn_at, rn, types, details, cancelled


def who_of(site, cid, claude, picked):
    it = claude.get((site, cid))
    if cid in picked or (it and it.get("note") == "사용자 지정"):
        return "사용자 지정(Claude 대리)", it
    return ("Claude", it) if it else ("사용자", None)


def map_link(site, cid, name, region, details):
    place = (details.get(cid) or {}).get("placeUrl") if site == "gangnam" else None
    return place or "https://map.naver.com/p/search/" + quote(f"{name} {region or ''}".strip())


def build_rows():
    data, claude, picked, gn_at, rn, types, details, cancelled = load()
    rows = []
    for c in data["campaigns"]:
        site, cid = c["site"], c["key"].split("-", 1)[1]
        who, it = who_of(site, cid, claude, picked)
        status = "선정" if c["status"] == "selected" else "신청"
        start = c.get("applyStart")
        if site == "reviewnote" and cid in rn:
            start = rn[cid][1] or start
            if rn[cid][2] == "1":
                status = "선정"
        applied_at = to_date(gn_at.get(cid)) if site == "gangnam" else None
        if not applied_at and it and it.get("date"):
            applied_at = to_date(it["date"])
        kind, menu = (types.get(cid) or ["", ""])[:2]
        review = f'{c.get("reviewStart") or ""} ~ {c.get("reviewEnd") or ""}'.strip(" ~")
        rows.append([SITE.get(site, site), cid, status, c.get("name"), kind, menu, c.get("region"), c.get("offer"),
                     applied_at, to_date(start), None, c.get("announce"), review, who,
                     map_link(site, cid, c.get("name") or "", c.get("region"), details)])
    for site, cid, name, region, day, by, reason in cancelled:
        kind, menu = (types.get(cid) or ["", ""])[:2]
        rows.append([SITE.get(site, site), cid, "취소", name, kind, menu, region, f"취소 {day} ({reason})",
                     None, None, None, None, "", by, map_link(site, cid, name, region, details)])
    order = {"선정": 0, "신청": 1, "취소": 2}
    rows.sort(key=lambda r: (order[r[2]], r[0], r[8] or datetime(2100, 1, 1)))
    return rows


def write(rows):
    wb = Workbook()
    ws = wb.active
    ws.title = "신청 내역"
    ws.append(HEAD)
    for r in rows:
        ws.append(r)
    n = len(rows) + 1
    for i in range(2, n + 1):
        ws[f"I{i}"].number_format = "yyyy-mm-dd hh:mm"
        ws[f"J{i}"].number_format = "yyyy-mm-dd"
        ws[f"K{i}"] = f'=IF(AND(ISNUMBER(I{i}),ISNUMBER(J{i})),INT(I{i})-J{i},"")'
        link = ws[f"O{i}"].value
        ws[f"O{i}"].hyperlink = link
        ws[f"O{i}"].value = "지도 열기"
        ws[f"O{i}"].font = Font(color="1F5FBF", underline="single")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="4A4A4A")
        cell.alignment = Alignment(horizontal="center", vertical="center")
    widths = [10, 9, 7, 24, 14, 18, 8, 36, 16, 11, 11, 11, 23, 18, 10]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "D2"
    ws.auto_filter.ref = f"A1:O{n}"
    dv = DataValidation(type="list", formula1='"신청,선정,취소"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add(f"C2:C{n}")
    colors = {"신청": "BDD7EE", "선정": "A9D08E", "취소": "F4B084"}
    for word, color in colors.items():
        ws.conditional_formatting.add(
            f"C2:C{n}", FormulaRule(formula=[f'$C2="{word}"'], fill=PatternFill("solid", bgColor=color),
                                    font=Font(bold=True)))
        ws.conditional_formatting.add(
            f"A2:O{n}", FormulaRule(formula=[f'$C2="취소"'], font=Font(color="9C9C9C"))) if word == "취소" else None
    note = wb.create_sheet("사용법")
    for line in [
        "상태 칸(신청/선정/취소)은 목록에서 고릅니다. 취소로 바꾸고 저장한 뒤 Claude에게 '엑셀 취소 반영'이라고 말하면 일괄 취소합니다.",
        "선정된 캠페인은 계정 정지 위험 때문에 취소로 바꿔도 취소하지 않고 알려만 드립니다.",
        "신청일: 강남맛집은 캠페인 페이지 신청자 목록의 시각, 리뷰노트·리뷰플레이스는 Claude가 신청한 날짜(사용자 신청은 사이트에서 확인 불가라 빈칸).",
        "시작일부터(일) = 신청일 - 신청 시작일.",
        f"만든 날: {date.today()}",
    ]:
        note.append([line])
    note.column_dimensions["A"].width = 120
    wb.save(OUT)


if __name__ == "__main__":
    rows = build_rows()
    write(rows)
    print(OUT, len(rows), {s: sum(1 for r in rows if r[2] == s) for s in ("신청", "선정", "취소")})
