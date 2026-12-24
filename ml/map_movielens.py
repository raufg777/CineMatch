"""Build a local movie-only crosswalk for the GroupLens ml-latest-small dataset."""

import argparse
from collections import Counter, defaultdict
import csv
from pathlib import Path
import re

from import_catalog import DATA, catalog_connection, catalog_keys, catalog_rows, default_dataset, load_movies, normalize, read_json


def title_keys(value):
    match = re.fullmatch(r"(.+?)\s+\((\d{4})\)\s*", value)
    if not match:
        return set()
    main, year = match[1], int(match[2])
    aliases = [main.split(" (", 1)[0]]
    aliases.extend(re.findall(r"\(a\.k\.a\. ([^()]+)\)", main, re.IGNORECASE))
    for index, title in enumerate(aliases):
        article = re.fullmatch(r"(.+), (The|A|An)", title, re.IGNORECASE)
        if article:
            aliases[index] = f"{article[2]} {article[1]}"
    return {(normalize(alias), year) for alias in aliases if normalize(alias)}


def candidates_by_key(catalog, movies, bound_sources):
    active = defaultdict(set)
    for row in catalog.values():
        target = (row["id"], row["slug"])
        for key in catalog_keys(row):
            active[key].add(target)
    candidates = defaultdict(set)
    for movie in movies:
        matched = {(catalog[mid]["id"], catalog[mid]["slug"]) for url in movie.sources.values()
                   if (mid := bound_sources.get(url)) is not None}
        if not matched:
            matched = set().union(*(active.get(key, set()) for key in movie.keys))
        for key in movie.keys:
            candidates[key].update(matched or {(None, movie.slug)})
    for key, targets in active.items():
        candidates[key].update(targets)
    return candidates


def reviewed_matches(path, links_path, catalog, bound_sources):
    with links_path.open(encoding="utf-8-sig", newline="") as file:
        imdb_ids = {int(row["movieId"]): "tt" + row["imdbId"].zfill(7) for row in csv.DictReader(file)}
    confirmed = {}
    for row in read_json(path):
        movielens_id = row["movielens_movie_id"]
        if imdb_ids.get(movielens_id) != row["imdb_id"]:
            raise ValueError(f"MovieLens IMDb ID changed for {movielens_id}")
        movie = catalog.get(bound_sources.get(row["source_url"]))
        if movie is None:
            continue
        if movie["release_year"] != row["year"]:
            raise ValueError(f"Catalogue year changed for confirmed MovieLens movie {movielens_id}")
        target = (movie["id"], movie["slug"])
        if movielens_id in confirmed or target in confirmed.values():
            raise ValueError(f"Duplicate reviewed match for MovieLens movie {movielens_id}")
        confirmed[movielens_id] = target
    return confirmed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=default_dataset())
    parser.add_argument("--movielens", type=Path, default=DATA / "movielens" / "movies.csv")
    parser.add_argument("--reviewed", type=Path)
    parser.add_argument("--output", type=Path, default=DATA.parent / "movielens_map.csv")
    args = parser.parse_args()

    movies, _ = load_movies(args.dataset)
    with catalog_connection() as connection:
        connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        catalog = {row["id"]: row for row in catalog_rows(connection)}
        has_sources = connection.execute("""
            SELECT to_regclass('public.catalog_movie_sources') IS NOT NULL AS present
        """).fetchone()["present"]
        bound_sources = {row["source_url"]: row["movie_id"] for row in connection.execute(
            "SELECT source_url, movie_id FROM public.catalog_movie_sources"
        )} if has_sources else {}
    candidates = candidates_by_key(catalog, movies, bound_sources)

    reviewed_path = args.reviewed
    if reviewed_path is None and args.movielens == DATA / "movielens" / "movies.csv":
        reviewed_path = DATA.parent / "movielens_reviewed.json"
    reviewed = {}
    if reviewed_path is not None:
        reviewed = reviewed_matches(reviewed_path, args.movielens.with_name("links.csv"), catalog, bound_sources)
    with args.movielens.open(encoding="utf-8-sig", newline="") as file:
        matches = []
        for row in csv.DictReader(file):
            movie_id = int(row["movieId"])
            targets = set().union(*(candidates.get(key, set()) for key in title_keys(row["title"])))
            matches.append((movie_id, {reviewed[movie_id]} if movie_id in reviewed else targets))
    counts = Counter(next(iter(targets)) for _, targets in matches if len(targets) == 1)
    stats = Counter()
    with args.output.open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(("movielens_movie_id", "status", "cinematch_movie_id",
                         "cinematch_slug", "proposed_catalog_slug"))
        for movielens_id, targets in sorted(matches):
            movie_id, slug, proposed = None, None, None
            if movielens_id in reviewed:
                status = "matched_imdb"
                movie_id, slug = reviewed[movielens_id]
            elif not targets:
                status = "unmatched"
            elif len(targets) != 1 or counts[next(iter(targets))] != 1:
                status = "ambiguous"
            else:
                movie_id, slug = next(iter(targets))
                status = "matched_title_year" if movie_id is not None else "candidate_only"
                if movie_id is None:
                    proposed, slug = slug, None
            writer.writerow((movielens_id, status, movie_id, slug, proposed))
            stats[status] += 1
    print(dict(sorted(stats.items())))


if __name__ == "__main__":
    main()
