"""Plan the changes between the Google Sheet and the local campaign data.

    python -I -X utf8 scripts/campaigns/sheet-sync.py <grid.json>

<grid.json> is a saved get_spreadsheet read of the sheet's 사이트..가게 columns with
`sheets.data.rowData.values.formattedValue` and `sheets.data.rowData.values.hyperlink`
(range '신청내역'!A1:C). Prints JSON:
  cancel        rows the user switched to 취소 that are still applied: cancel these on the site first
  selected      rows marked 취소 that are selected: never cancel (account suspension), report only
  status        [{"range": "'신청내역'!B7", "value": "선정"}] where the site status changed
  append        new rows to write after the last row (`append_at` is the first empty row, A1 notation)
Rows the user marked 취소 keep 취소 until the cancel is done; status never overwrites them.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("sheet_values", os.path.join(os.path.dirname(os.path.abspath(__file__)), "sheet-values.py"))
sv = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(sv)

grid = json.load(open(sys.argv[1], encoding="utf-8"))
grid = grid.get("content", grid)
rows = grid["sheets"][0]["data"][0].get("rowData", [])
local = sv.rows_by_key()
i_status = sv.HEAD.index("상태")
plan = {"cancel": [], "selected": [], "status": [], "append": [], "append_at": None}
seen = set()
for n, row in enumerate(rows[1:], start=2):
    vals = row.get("values", [])
    if len(vals) < 3:
        continue
    key = sv.key_of(vals[2].get("hyperlink"))
    if not key:
        continue
    seen.add(key)
    sheet_status = vals[1].get("formattedValue")
    mine = local.get(key)
    live = mine[i_status] if mine else "취소"
    if sheet_status == "취소" and live != "취소":
        item = {"site": key[0], "id": key[1], "name": vals[2].get("formattedValue"), "row": n}
        plan["selected" if live == "선정" else "cancel"].append(item)
    elif sheet_status != live:
        plan["status"].append({"range": f"'신청내역'!B{n}", "value": live})
plan["append"] = [r for k, r in local.items() if k not in seen]
plan["append_at"] = f"'신청내역'!A{len(rows) + 1}"
print(json.dumps(plan, ensure_ascii=False, indent=1))
