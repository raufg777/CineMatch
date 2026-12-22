"""Merge CineMatch movie catalogues without changing either source JSON.
Python 3.10+; pip install openpyxl
Run again after filling Да/Нет in merged_data/review.xlsx.
"""
import argparse
import copy
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

HEADERS = ["ID пары", "Название Киночек", "Название Kins", "Год Киночек",
           "Год Kins", "Карточка Киночек", "Карточка Kins", "Причина",
           "Сходство", "Это один фильм? (Да/Нет)", "Статус"]


def load(path):
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, list):
        raise ValueError(f"{path}: expected JSON array")
    return data


def save(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def norm(title):
    if not isinstance(title, str):
        return ""
    t = unicodedata.normalize("NFKC", title).casefold().replace("ё", "е")
    # Keep meaningful mathematical symbols: '1+1' is not '11' or '1 1'.
    t = re.sub(r"[^\w+&]+", " ", t, flags=re.UNICODE)
    t = re.sub(r"\s*([+&])\s*", r"\1", t)
    return " ".join(t.replace("_", " ").split())


def aliases(record):
    a = record.get("title_aliases") or []
    if isinstance(a, str):
        a = [a]
    return {n for x in [record.get("title"), record.get("original_title"), *a] if (n := norm(x))}


def year(record):
    try:
        n = int(record.get("year"))
        return n if 1880 <= n <= 2100 else None
    except (ValueError, TypeError):
        return None


def identity(record):
    value = record.get("source_url") or record.get("source_id")
    if not value:
        raise ValueError(f"Record without source URL or ID: {record.get('title')}")
    return str(value)


def pid(a, b):
    return hashlib.sha256((identity(a) + "\n" + identity(b)).encode()).hexdigest()[:24]


def unique_records(records, source):
    out = {}
    for r in records:
        if not isinstance(r, dict):
            raise ValueError("Invalid movie record")
        k = identity(r)
        if k in out:
            raise ValueError(f"Duplicate record identity in {source}: {k}")
        out[k] = r
    return list(out.values())


def http_url(value):
    if not isinstance(value, str):
        return False
    try:
        p = urlsplit(value)
        return p.scheme in ("http", "https") and bool(p.hostname) and not p.username and not p.password
    except ValueError:
        return False


def canonical_url(value):
    if not http_url(value):
        return value
    p = urlsplit(value)
    # Keep query strings (may contain the actual title ID).
    return urlunsplit((p.scheme.lower(), p.netloc.lower(), p.path.rstrip("/"), p.query, ""))


def read_decisions(path):
    if not path.exists():
        return {}
    wb = load_workbook(path, read_only=True, data_only=True)
    try:
        ws = wb["Проверка"]
        rows = ws.iter_rows(values_only=True)
        headers = list(next(rows))
        i, j = headers.index(HEADERS[0]), headers.index(HEADERS[9])
        decisions = {}
        for r in rows:
            if r[i] and str(r[j] or "").strip():
                d = str(r[j]).strip().casefold()
                if d not in ("да", "нет"):
                    raise ValueError(f"Invalid decision for {r[i]}: {r[j]}; use Да / Нет")
                decisions[str(r[i])] = d
        return decisions
    finally:
        wb.close()


def similar(a, b):
    # Pure Python; cheap length and character filters prevent unnecessary comparisons.
    best = 0.0
    for x in a:
        for y in b:
            if min(len(x), len(y)) < 5 or min(len(x), len(y)) / max(len(x), len(y)) < .65:
                continue
            if set(x).isdisjoint(y):
                continue
            s = SequenceMatcher(None, x, y, autojunk=False)
            if s.real_quick_ratio() >= .80 and s.quick_ratio() >= .80:
                best = max(best, s.ratio())
    return best


def candidates(left, right, threshold):
    a_alias, b_alias = [aliases(r) for r in left], [aliases(r) for r in right]
    a_year, b_year = [year(r) for r in left], [year(r) for r in right]
    by_alias, by_year = defaultdict(set), defaultdict(set)
    for j, aa in enumerate(b_alias):
        for v in aa:
            by_alias[v].add(j)
        by_year[b_year[j]].add(j)
    pairs = {}
    for i, aa in enumerate(a_alias):
        exact = set().union(*(by_alias[v] for v in aa)) if aa else set()
        for j in exact:
            y1, y2 = a_year[i], b_year[j]
            if y1 is not None and y1 == y2:
                reason = "Точное название и год"
            elif y1 is None or y2 is None:
                reason = "Точное название, год отсутствует"
            else:
                reason = "Одинаковое название, разные годы"
            pairs[i, j] = (reason, 1.0)
        if a_year[i] is not None:
            nearby = set().union(*(by_year[y] for y in range(a_year[i]-1, a_year[i]+2)))
            for j in nearby - exact:
                score = similar(aa, b_alias[j])
                if score >= threshold:
                    pairs[i, j] = ("Похожие названия, близкий год", score)
    return pairs


def write_review(path, rows):
    wb = Workbook()
    ws = wb.active
    ws.title = "Проверка"
    ws.append(HEADERS)
    for row in rows:
        ws.append(row)
        for cell in ws[ws.max_row]:
            if isinstance(cell.value, str):
                cell.data_type = "s"  # Never interpret source titles as formulas.
            cell.alignment = Alignment(vertical="top", wrap_text=True)
        for col in (6, 7):
            c = ws.cell(ws.max_row, col)
            if http_url(c.value):
                c.hyperlink = c.value
                c.style = "Hyperlink"
                c.alignment = Alignment(vertical="top", wrap_text=True)
        ws.cell(ws.max_row, 9).number_format = "0.0%"
        ws.row_dimensions[ws.max_row].height = 48
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="24354B")
        c.alignment = Alignment(wrap_text=True, vertical="center")
    ws.row_dimensions[1].height = 32
    for col, width in zip("ABCDEFGHIJK", [27, 38, 38, 13, 13, 52, 52, 34, 13, 25, 30]):
        ws.column_dimensions[col].width = width
    ws.column_dimensions["A"].hidden = True
    ws.freeze_panes = "D2"
    ws.auto_filter.ref = ws.dimensions
    dv = DataValidation(type="list", formula1='"Да,Нет"', allow_blank=True, showErrorMessage=True)
    dv.error = "Выберите Да или Нет."
    dv.errorTitle = "Некорректное значение"
    ws.add_data_validation(dv)
    dv.add(f"J2:J{max(2, ws.max_row)}")
    notes = wb.create_sheet("Инструкция")
    for line in [
        "Откройте обе карточки и сравните название, год, оригинальное название и описание.",
        "Да — это один фильм. Нет — разные фильмы. Пустая ячейка — пока не объединять.",
        "Не меняйте ID пары. Закройте Excel и повторно запустите merge_datasets.py.",
        "Решения сохраняются в этом файле. Скопируйте его перед ручными изменениями при необходимости.",
        "Если один фильм отмечен Да для нескольких карточек, они не будут объединены до исправления.",
    ]:
        notes.append([line])
    notes.column_dimensions["A"].width = 110
    tmp = path.with_name(path.stem + ".tmp.xlsx")
    wb.save(tmp)
    tmp.replace(path)


def source_info(record):
    return {k: record.get(k) for k in ("source", "source_url", "source_id", "title", "original_title", "year", "ratings", "external_rating")}


def combine(a, b=None, status="unmatched"):
    records = [r for r in (a, b) if r is not None]
    result = copy.deepcopy(records[0])
    result["merge_status"] = status
    result["sources"] = [source_info(r) for r in records]
    result["source_urls"] = {r.get("source"): r.get("source_url") for r in records}
    result["ratings_by_source"] = {r.get("source"): r.get("ratings") for r in records}
    if b:
        result["source"] = "merged"
        for field in ("title", "original_title", "year", "description", "poster_url", "external_rating", "ratings", "duration_minutes"):
            if result.get(field) is None or result.get(field) == "":
                result[field] = copy.deepcopy(b.get(field))
    genres = {}
    combined_aliases = {}
    for r in records:
        for g in r.get("genres") or []:
            genres.setdefault(norm(g), g)
        for name in [r.get("title"), r.get("original_title"), *(r.get("title_aliases") or [])]:
            if norm(name):
                combined_aliases.setdefault(norm(name), name)
    result["genres"] = list(genres.values())
    result["title_aliases"] = list(combined_aliases.values())
    result["offers_without_link"] = [dict(o, source=r.get("source")) for r in records for o in r.get("offers_without_link") or []]
    links = {}
    result["unresolved_watch_links"] = []
    for r in records:
        for raw in r.get("watch_links") or []:
            link = copy.deepcopy(raw)
            link["source"] = r.get("source")
            if not http_url(link.get("url")):
                result["unresolved_watch_links"].append(link)
                continue
            # Region unknown is not the same as RU. Preserve distinct access and packages.
            key = (canonical_url(link["url"]), norm(link.get("provider")),
                   link.get("country"), link.get("access_type") or "unknown", link.get("additional_access"))
            if key not in links:
                link["sources"] = [r.get("source")]
                links[key] = link
            else:
                old = links[key]
                if r.get("source") not in old["sources"]:
                    old["sources"].append(r.get("source"))
                for k, v in link.items():
                    if old.get(k) is None and v is not None:
                        old[k] = v
    result["watch_links"] = list(links.values())
    return result


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--kinocheck", type=Path, default=Path("kinocheck_data/movies.json"))
    p.add_argument("--kins", type=Path, default=Path("kins_data/movies.json"))
    p.add_argument("--out", type=Path, default=Path("merged_data"))
    p.add_argument("--threshold", type=float, default=.86)
    args = p.parse_args()
    if not .80 <= args.threshold <= 1:
        p.error("threshold must be between .80 and 1")
    if args.kinocheck.resolve() == args.kins.resolve():
        p.error("The inputs must be different files")
    if (args.out / "movies.json").resolve() in (args.kinocheck.resolve(), args.kins.resolve()):
        p.error("Output must not overwrite an input")
    left = unique_records(load(args.kinocheck), "kinocheck")
    right = unique_records(load(args.kins), "kins")
    if not left or not right:
        p.error("Both input datasets must contain movies.")
    args.out.mkdir(parents=True, exist_ok=True)
    review = args.out / "review.xlsx"
    decisions_path = args.out / "decisions.json"
    decisions = json.loads(decisions_path.read_text(encoding="utf-8")) if decisions_path.exists() else {}
    # Blank cells in the current workbook deliberately clear previously saved choices.
    if review.exists():
        wb = load_workbook(review, read_only=True, data_only=True)
        try:
            for row in wb["Проверка"].iter_rows(min_row=2, values_only=True):
                if row[0]:
                    decisions.pop(str(row[0]), None)
        finally:
            wb.close()
        decisions.update(read_decisions(review))
    print(f"Matching {len(left)} / {len(right)} movies...", flush=True)
    pairs = candidates(left, right, args.threshold)
    # A previous manually reviewed pair survives a change in threshold.
    left_ids = {identity(r): i for i, r in enumerate(left)}
    right_ids = {identity(r): j for j, r in enumerate(right)}
    pairmap_path = args.out / "review_pair_ids.json"
    pairmap = json.loads(pairmap_path.read_text(encoding="utf-8")) if pairmap_path.exists() else {}
    for k in decisions:
        if k in pairmap:
            x, y = pairmap[k]
            if x in left_ids and y in right_ids:
                pairs.setdefault((left_ids[x], right_ids[y]), ("Ранее проверенная пара", 0.0))
    pids = {(i,j): pid(left[i], right[j]) for i,j in pairs}
    active = {ij: decisions.get(k) for ij,k in pids.items()}
    yes = [ij for ij,d in active.items() if d == "да"]
    ay, by = Counter(i for i,j in yes), Counter(j for i,j in yes)
    conflicts = {(i,j) for i,j in yes if ay[i] > 1 or by[j] > 1}
    blocked_a = {i for i,j in conflicts}
    blocked_b = {j for i,j in conflicts}
    matched = {(i,j): "manual" for i,j in yes if (i,j) not in conflicts}
    used_a = {i for i,j in matched}
    used_b = {j for i,j in matched}
    # Count exact same-year candidates on both sides. A fuzzy alternative cannot
    # become automatic; an explicit No never makes a different candidate exact.
    exact = [(i,j) for (i,j),(reason,score) in pairs.items()
             if reason == "Точное название и год" and active[i,j] != "нет"]
    ax, bx = Counter(i for i,j in exact), Counter(j for i,j in exact)
    for i,j in exact:
        if ax[i] == bx[j] == 1 and i not in used_a | blocked_a and j not in used_b | blocked_b:
            matched[i,j] = "automatic"
            used_a.add(i)
            used_b.add(j)
    rows = []
    pending_a, pending_b = set(), set()
    for (i,j), (reason, score) in pairs.items():
        d = active[i,j]
        kind = matched.get((i,j))
        if kind == "automatic" and not d:
            continue
        if d == "нет":
            status = "Отклонено"
        elif (i,j) in conflicts:
            status = "КОНФЛИКТ: несколько Да"
        elif kind == "manual":
            status = "Объединено вручную"
        elif i in used_a or j in used_b:
            status = "Уже есть другое совпадение"
            if not d:
                continue
        else:
            status = "Нужно проверить"
        if status in ("Нужно проверить", "КОНФЛИКТ: несколько Да"):
            pending_a.add(i)
            pending_b.add(j)
        a,b = left[i], right[j]
        rows.append([pids[i,j], a.get("title"), b.get("title"), year(a), year(b),
                     a.get("source_url"), b.get("source_url"), reason, score,
                     d.capitalize() if d else "", status])
        pairmap[pids[i,j]] = [identity(a), identity(b)]
    rows.sort(key=lambda r: (r[10] not in ("КОНФЛИКТ: несколько Да", "Нужно проверить"), str(r[1]), str(r[2])))
    write_review(review, rows)
    save(decisions_path, decisions)
    save(pairmap_path, pairmap)
    output = [combine(left[i], right[j], status) for (i,j),status in sorted(matched.items())]
    only_left = [combine(r, status="pending_review" if i in pending_a else "unmatched") for i,r in enumerate(left) if i not in used_a]
    only_right = [combine(r, status="pending_review" if j in pending_b else "unmatched") for j,r in enumerate(right) if j not in used_b]
    output += only_left + only_right
    save(args.out / "movies.json", output)
    save(args.out / "only_kinocheck.json", only_left)
    save(args.out / "only_kins.json", only_right)
    report = {"kinocheck": len(left), "kins": len(right),
              "automatic_matches": sum(s == "automatic" for s in matched.values()),
              "manual_matches": sum(s == "manual" for s in matched.values()),
              "pending_pairs": sum(r[10] == "Нужно проверить" for r in rows),
              "conflicting_pairs": len(conflicts),
              "only_kinocheck": len(only_left), "only_kins": len(only_right),
              "merged_movies": len(output),
              "movies_with_links": sum(bool(r["watch_links"]) for r in output),
              "watch_links": sum(len(r["watch_links"]) for r in output)}
    save(args.out / "merge_report.json", report)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print("Review:", review)
    print("Merged:", args.out / "movies.json")


if __name__ == "__main__":
    main()
