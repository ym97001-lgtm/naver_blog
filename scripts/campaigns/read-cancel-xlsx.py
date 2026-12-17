"""List the rows the user switched to 취소 in analysis/campaigns/체험단-신청내역.xlsx.

    python -I -X utf8 scripts/campaigns/read-cancel-xlsx.py

Compares the workbook's 상태 column with the live state (web/data/campaigns.json and
analysis/campaigns/cancelled.tsv) and prints JSON: `cancel` = still applied, cancel these;
`selected` = marked 취소 but selected, never cancel (account suspension), only report.
"""
import csv
import json
import os

from openpyxl import load_workbook

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
A = os.path.join(ROOT, "analysis", "campaigns")
SITE = {"강남맛집": "gangnam", "리뷰노트": "reviewnote", "리뷰플레이스": "reviewplace"}

data = json.load(open(os.path.join(ROOT, "web", "data", "campaigns.json"), encoding="utf-8"))
live = {(c["site"], c["key"].split("-", 1)[1]): c["status"] for c in data["campaigns"]}
with open(os.path.join(A, "cancelled.tsv"), encoding="utf-8") as f:
    done = {(r[0], r[1]) for r in list(csv.reader(f, delimiter="\t"))[1:] if r}

ws = load_workbook(os.path.join(A, "체험단-신청내역.xlsx")).active
head = [c.value for c in ws[1]]
col = {h: i for i, h in enumerate(head)}
out = {"cancel": [], "selected": []}
for r in ws.iter_rows(min_row=2, values_only=True):
    if r[col["상태"]] != "취소":
        continue
    key = (SITE.get(r[col["사이트"]]), str(r[col["id"]]))
    if key in done or key not in live:
        continue
    item = {"site": key[0], "id": key[1], "name": r[col["가게"]], "who": r[col["신청한 사람"]]}
    out["selected" if live[key] == "selected" else "cancel"].append(item)
print(json.dumps(out, ensure_ascii=False, indent=1))
