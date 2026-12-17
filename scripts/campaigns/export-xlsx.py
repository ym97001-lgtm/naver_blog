"""Build the campaign list workbook the user filters and edits.

    python -I -X utf8 scripts/campaigns/export-xlsx.py

Writes analysis/campaigns/체험단-신청내역.xlsx from web/data/campaigns.json and the git-ignored
files read by xlsx_sources.py. The 상태 column is a 신청/선정/취소 dropdown; rows the user switches
to 취소 are cancelled via read-cancel-xlsx.py (docs/systems/04-campaign-dashboard.md).
Visit days are seven 월..일 cells (O green / X red / ? grey) with the hours in a separate cell.
"""
import os
import sys
from datetime import date, datetime

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.table import Table, TableStyleInfo

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import xlsx_sources as xs  # noqa: E402
from visit_schedule import DAYS, parse  # noqa: E402

OUT = os.path.join(xs.A, "체험단-신청내역.xlsx")
SITE = {"gangnam": "강남맛집", "reviewnote": "리뷰노트", "reviewplace": "리뷰플레이스"}
CAMPAIGN_URL = {"gangnam": "https://xn--939au0g4vj8sq.net/cp/?id={}", "reviewnote": "https://www.reviewnote.co.kr/campaigns/{}",
                "reviewplace": "https://www.reviewplace.co.kr/pr/?id={}"}
HEAD = (["사이트", "상태", "가게", "종류", "주력 메뉴", "지역", "가까운 역", "제공 내용", "신청일", "신청 시작일", "시작일부터(일)"]
        + list(DAYS) + ["가능 시간", "요일·시간 근거", "발표일", "리뷰 기간", "신청한 사람", "네이버 지도"])
COL = {h: get_column_letter(i + 1) for i, h in enumerate(HEAD)}


def schedule(src, site, cid):
    text, label = xs.visit_source(src, site, cid)
    marks, hours = parse(text, partial=label.startswith("영업시간")) if text else ({d: "?" for d in DAYS}, "")
    fix = src["schedule_fix"].get(cid)
    if fix:  # hand-checked: days as e.g. OOOOXXX, then hours, then note
        marks = dict(zip(DAYS, fix[0]))
        hours = fix[1] if len(fix) > 1 and fix[1] else hours
        label = fix[2] if len(fix) > 2 and fix[2] else label
    basis = f"{label}: {text}" if text else label
    return [marks[d] for d in DAYS], hours, (basis[:160] + "…") if len(basis) > 160 else basis


def campaign_row(src, c):
    site, cid = c["site"], c["key"].split("-", 1)[1]
    who, it = xs.who_of(src, site, cid)
    status = "선정" if c["status"] == "selected" else "신청"
    start, rn = c.get("applyStart"), src["rn"].get(cid)
    if site == "reviewnote" and rn:
        start = rn[1] or start
        status = "선정" if rn[2] == "1" else status
    applied_at = xs.to_date(src["gn_at"].get(cid)) if site == "gangnam" else None
    if not applied_at and it and it.get("date"):
        applied_at = xs.to_date(it["date"])
    start_d = xs.to_date(start)
    gap = (applied_at.date() - start_d.date()).days if applied_at and start_d else None
    kind, menu = (src["types"].get(cid) or ["", ""])[:2]
    kw = rn[3] if site == "reviewnote" and rn else ",".join((src["details"].get(cid) or {}).get("keywords") or [])
    days, hours, basis = schedule(src, site, cid)
    review = f'{c.get("reviewStart") or ""} ~ {c.get("reviewEnd") or ""}'.strip(" ~")
    return ([SITE[site], status, c.get("name"), kind, menu, c.get("region"), xs.nearest_station(src, c, kw, cid),
             c.get("offer"), applied_at, start_d, gap] + days
            + [hours, basis, c.get("announce"), review, who, xs.map_link(src, site, cid, c.get("name") or "", c.get("region")),
               c.get("url") or CAMPAIGN_URL[site].format(cid)])


def build_rows():
    src = xs.load()
    rows = [campaign_row(src, c) for c in src["data"]["campaigns"]]
    for site, cid, name, region, day, by, reason in src["cancelled"]:
        kind, menu = (src["types"].get(cid) or ["", ""])[:2]
        rows.append([SITE[site], "취소", name, kind, menu, region, "", f"취소 {day} ({reason})", None, None, None]
                    + [""] * 7 + ["", "", None, "", by, xs.map_link(src, site, cid, name, region), CAMPAIGN_URL[site].format(cid)])
    order = {"선정": 0, "신청": 1, "취소": 2}
    rows.sort(key=lambda r: (order[r[1]], r[0], r[8] or datetime(2100, 1, 1)))
    return rows


def style_sheet(ws, n):
    widths = {"사이트": 10, "상태": 7, "가게": 24, "종류": 14, "주력 메뉴": 18, "지역": 8, "가까운 역": 17, "제공 내용": 34,
              "신청일": 16, "신청 시작일": 11, "시작일부터(일)": 8, "가능 시간": 22, "요일·시간 근거": 40, "발표일": 11,
              "리뷰 기간": 23, "신청한 사람": 17, "네이버 지도": 10}
    for h, col in COL.items():
        ws.column_dimensions[col].width = widths.get(h, 4.5)
    ws.freeze_panes = "D2"
    # An Excel table puts a filter button on every header cell.
    table = Table(displayName="ApplyList", ref=f"A1:{COL['네이버 지도']}{n}")
    table.tableStyleInfo = TableStyleInfo(name="TableStyleLight9", showRowStripes=True)
    ws.add_table(table)
    for word, color in {"신청": "BDD7EE", "선정": "A9D08E", "취소": "F4B084"}.items():
        ws.conditional_formatting.add(f"B2:B{n}", FormulaRule(formula=[f'$B2="{word}"'],
                                      fill=PatternFill("solid", bgColor=color), font=Font(bold=True)))
    day_range = f"{COL['월']}2:{COL['일']}{n}"
    first = f"{COL['월']}2"
    for mark, fill, font in (("O", "63BE7B", "FFFFFF"), ("X", "F8696B", "FFFFFF"), ("?", "D9D9D9", "7F7F7F")):
        ws.conditional_formatting.add(day_range, FormulaRule(formula=[f'{first}="{mark}"'],
                                      fill=PatternFill("solid", bgColor=fill), font=Font(bold=True, color=font)))
    ws.conditional_formatting.add(f"C2:{COL['네이버 지도']}{n}", FormulaRule(formula=['$B2="취소"'], font=Font(color="9C9C9C")))


def add_status_lists(ws, n):
    dv = DataValidation(type="list", formula1='"신청,선정,취소"', allow_blank=False)
    # Selected campaigns are never cancelled (account suspension), so their cell only offers 선정.
    dv_sel = DataValidation(type="list", formula1='"선정"', allow_blank=False, showErrorMessage=True,
                            errorTitle="선정은 취소 불가", error="선정된 캠페인은 취소하지 않습니다 (계정 정지 위험).")
    ws.add_data_validation(dv)
    ws.add_data_validation(dv_sel)
    for i in range(2, n + 1):
        (dv_sel if ws[f"B{i}"].value == "선정" else dv).add(f"B{i}")


def write(rows):
    wb = Workbook()
    ws = wb.active
    ws.title = "신청내역"
    ws.append(HEAD)
    for r in rows:
        ws.append(r[:-1])
    n = len(rows) + 1
    center = Alignment(horizontal="center", vertical="center")
    for i, r in enumerate(rows, start=2):
        ws[f"{COL['신청일']}{i}"].number_format = "yyyy-mm-dd hh:mm"
        ws[f"{COL['신청 시작일']}{i}"].number_format = "yyyy-mm-dd"
        for d in DAYS:
            ws[f"{COL[d]}{i}"].alignment = center
        ws[f"{COL['시작일부터(일)']}{i}"].alignment = center
        # The campaign page link on the shop name carries the campaign id (read-cancel-xlsx.py reads it).
        ws[f"C{i}"].hyperlink = r[-1]
        link = ws[f"{COL['네이버 지도']}{i}"]
        link.hyperlink, link.value = link.value, "지도 열기"
        link.font = Font(color="1F5FBF", underline="single")
    for cell in ws[1]:
        cell.alignment = center
    style_sheet(ws, n)
    add_status_lists(ws, n)
    note = wb.create_sheet("사용법")
    for line in [
        "맨 윗줄 각 칸의 ▼ 버튼으로 사이트·상태·종류·지역·요일 등을 골라 볼 수 있습니다.",
        "상태 칸(신청/선정/취소)은 목록에서 고릅니다. 취소로 바꾸고 저장한 뒤 Claude에게 '엑셀 취소 반영'이라고 말하면 일괄 취소합니다.",
        "선정된 캠페인은 계정 정지 위험 때문에 취소하지 않습니다. 선정 행은 상태를 선정으로만 고를 수 있습니다.",
        "월~일: O(초록)=방문 가능, X(빨강)=불가 또는 휴무, ?(회색)=정보 없음. 가능 시간은 따로 적었습니다.",
        "요일·시간 근거: 캠페인 가이드에 적힌 체험 가능 요일·시간. 가이드에 없으면 카카오맵 영업시간.",
        "신청일: 강남맛집은 캠페인 페이지 신청자 목록의 시각, 리뷰노트·리뷰플레이스는 Claude가 신청한 날짜(사용자 신청은 확인 불가라 빈칸).",
        "시작일부터(일) = 신청일 - 신청 시작일.",
        f"만든 날: {date.today()}",
    ]:
        note.append([line])
    note.column_dimensions["A"].width = 120
    wb.save(OUT)


if __name__ == "__main__":
    rows = build_rows()
    write(rows)
    print(OUT, len(rows), {s: sum(1 for r in rows if r[1] == s) for s in ("신청", "선정", "취소")})
