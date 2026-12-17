"""Campaign rows for the Google Sheet (same columns as export-xlsx.py).

    python -I -X utf8 scripts/campaigns/sheet-values.py > rows.json     # whole table, header first

The shop name is =HYPERLINK(campaign page) so the sheet keeps the campaign id without an id column;
the map column is =HYPERLINK(map, "지도 열기"). sheet-sync.py imports rows_by_key().
"""
import importlib.util
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("export_xlsx", os.path.join(HERE, "export-xlsx.py"))
ex = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ex)
HEAD = ex.HEAD


def cell(v):
    if v is None:
        return ""
    if hasattr(v, "strftime"):
        return v.strftime("%Y-%m-%d %H:%M") if (v.hour or v.minute) else v.strftime("%Y-%m-%d")
    if isinstance(v, str) and v and v[0] in "=+-@":
        return "'" + v
    return v


def key_of(url):
    """('gangnam', '2390894') style key from a campaign page link."""
    m = re.search(r"(xn--939au0g4vj8sq|reviewnote|reviewplace)\.\D*?(?:id=|campaigns/)(\d+)", url or "")
    site = {"xn--939au0g4vj8sq": "gangnam"}.get(m.group(1), m.group(1)) if m else None
    return (site, m.group(2)) if m else None


def rows_by_key():
    q = lambda s: str(s or "").replace('"', '""')
    i_shop, i_map = HEAD.index("가게"), HEAD.index("네이버 지도")
    out = {}
    for r in ex.build_rows():
        row = [cell(v) for v in r[:-1]]
        row[i_shop] = f'=HYPERLINK("{q(r[-1])}","{q(r[i_shop])}")'
        row[i_map] = f'=HYPERLINK("{q(r[i_map])}","지도 열기")'
        out[key_of(r[-1])] = row
    return out


if __name__ == "__main__":
    print(json.dumps([HEAD] + list(rows_by_key().values()), ensure_ascii=False))
