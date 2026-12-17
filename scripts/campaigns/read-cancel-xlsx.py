"""List the rows the user switched to 취소 in analysis/campaigns/체험단-신청내역.xlsx.

    python -I -X utf8 scripts/campaigns/read-cancel-xlsx.py

The campaign id comes from the link on the 가게 cell (the sheet has no id column). Compares the
workbook's 상태 with the live state (web/data/campaigns.json, analysis/campaigns/cancelled.tsv) and
prints JSON: `cancel` = still applied, cancel these; `selected` = selected, never cancel, report only.
"""
import csv
import json
import os
import re

from openpyxl import load_workbook

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
A = os.path.join(ROOT, "analysis", "campaigns")
SITE = {"강남맛집": "gangnam", "리뷰노트": "reviewnote", "리뷰플레이스": "reviewplace"}

data = json.load(open(os.path.join(ROOT, "web", "data", "campaigns.json"), encoding="utf-8"))
live = {(c["site"], c["key"].split("-", 1)[1]): c["status"] for c in data["campaigns"]}
with open(os.path.join(A, "cancelled.tsv"), encoding="utf-8") as f:
    done = {(r[0], r[1]) for r in list(csv.reader(f, delimiter="\t"))[1:] if r}

ws = load_workbook(os.path.join(A, "체험단-신청내역.xlsx")).active
col = {c.value: i for i, c in enumerate(ws[1])}
out = {"cancel": [], "selected": [], "no_link": []}
for row in ws.iter_rows(min_row=2):
    if row[col["상태"]].value != "취소":
        continue
    shop = row[col["가게"]]
    m = re.search(r"(?:id=|campaigns/)(\d+)", shop.hyperlink.target if shop.hyperlink else "")
    if not m:
        out["no_link"].append(shop.value)
        continue
    key = (SITE.get(row[col["사이트"]].value), m.group(1))
    if key in done or key not in live:
        continue
    item = {"site": key[0], "id": key[1], "name": shop.value, "who": row[col["신청한 사람"]].value}
    out["selected" if live[key] == "selected" else "cancel"].append(item)
print(json.dumps(out, ensure_ascii=False, indent=1))
