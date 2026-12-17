"""Turn free-text visit rules ("평일 17시 이후 / 금,토 체험 불가") into per-weekday marks and a time text.

parse(text) -> (marks, time_text) where marks maps 월..일 to "O" (available), "X" (not) or "?" (unknown).
Rules are heuristics over the campaign guide or the map's opening hours; overrides live in
analysis/campaigns/visit-schedule.tsv.
"""
import re

DAYS = "월화수목금토일"
NEG = re.compile(r"(불가|휴무|제외|피해|안\s*됩|어렵)")
TIME_RANGE = re.compile(
    r"(?:오전|오후)?\s*\d{1,2}(?::\d\d|시(?:\s*\d{1,2}분)?|시\s*반)?\s*[~\-]\s*(?:오전|오후)?\s*\d{1,2}(?::\d\d|시(?:\s*\d{1,2}분)?)?"
    r"|(?:오전|오후)?\s*\d{1,2}(?::\d\d|시)\s*(?:이후|이전|부터|까지|전)")


def _expand(token):
    token = token.replace(" ", "")
    if token == "매일":
        return set(DAYS)
    if token == "평일":
        return set("월화수목금")
    if token == "주말":
        return set("토일")
    m = re.fullmatch(r"([월화수목금토일])(?:요일)?[~\-]([월화수목금토일])(?:요일)?", token)
    if m:
        a, b = DAYS.index(m.group(1)), DAYS.index(m.group(2))
        return {DAYS[(a + k) % 7] for k in range((b - a) % 7 + 1)}
    return {ch for ch in token.replace("요일", "") if ch in DAYS}


DAY_TOKEN = re.compile(
    r"매일|평일|주말|[월화수목금토일](?:요일)?\s*[~\-]\s*[월화수목금토일](?:요일)?"
    r"|(?:[월화수목금토일](?:요일)?\s*[,·./]?\s*){1,7}(?=\s*(?:요일|만|에만|체험|방문|가능|불가|휴무|제외|\d|$|\(|\s))")


def _days_in(segment):
    found = set()
    for m in DAY_TOKEN.finditer(segment):
        found |= _expand(m.group(0))
    return found


def parse(text, partial=False):
    """partial=True for map opening hours: the map shows only its first schedule line, so days it
    does not mention are unknown (?) rather than closed."""
    if not text:
        return {d: "?" for d in DAYS}, ""
    yes, no, times = set(), set(), []
    for seg in re.split(r"\s*[/|·]\s*", text):
        seg = seg.strip()
        if not seg or re.match(r"(라스트오더|휴게시간|브레이크)", seg):
            continue
        days = _days_in(seg)
        if "공휴일" in seg and not days:
            continue
        if NEG.search(seg):
            # "평일 11시~16시 불가" limits hours, not days; only a day-only refusal closes the day.
            if not TIME_RANGE.search(seg):
                no |= days
            continue
        yes |= days
        for m in TIME_RANGE.finditer(seg):
            t = m.group(0).strip()
            if t not in times:
                times.append(t)
    if not yes:
        yes = set(DAYS)
    if partial:
        marks = {d: ("X" if d in no else "O" if d in yes else "?") for d in DAYS}
    else:
        marks = {d: ("X" if d in no or d not in yes else "O") for d in DAYS}
    return marks, ", ".join(times[:3])
