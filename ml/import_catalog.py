"""Audit a prepared movie dataset and import the approved part into CineMatch."""

import argparse
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
import json
import math
from pathlib import Path
import re
import unicodedata
from urllib.parse import parse_qsl, urlsplit


DATA = Path(__file__).resolve().parent / "data" / "datasets"
EXCLUSIONS = Path(__file__).resolve().with_name("catalog_exclusions.json")
CATALOG_MIN_YEAR = 1980
CATALOG_MAX_YEAR = 2026
HOSTS = {"kins": "kins.ru", "kinocheck": "kinocheck.ru"}
RIGHTS_FIELDS = {"metadata", "description", "poster", "rating", "watch_links"}
PROVIDER_PATHS = {
    "ivi.ru": r"/watch/[^/]+",
    "okko.tv": r"/movie/[^/]+",
    "wink.ru": r"/movies/[^/]+",
    "kinoflex.ru": r"/movie/[^/]+",
    "tvoe.live": r"/p/[^/]+",
    "kion.ru": r"/(?:video/(?:movie/)?|film/)[^/]+",
    "premier.one": r"/show/[^/]+",
    "start.ru": r"/watch/[^/]+",
    "amediateka.ru": r"/watch/[^/]+",
    "www.kinopoisk.ru": r"/film/\d+",
    "hd.kinopoisk.ru": r"/(?:film/)?[a-z0-9]{16,}",
}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def clean(value):
    return value.strip() if isinstance(value, str) and "\0" not in value else ""


def normalize(value):
    value = unicodedata.normalize("NFKC", clean(value)).casefold().replace("ё", "е")
    return " ".join(re.findall(r"[^\W_]+|\+", value))


def load_exclusions():
    policy = read_json(EXCLUSIONS)
    genres = {normalize(genre) for genre in policy["genres"]}
    titles = {(normalize(title), film["year"]) for film in policy["films"] for title in film["titles"]}
    return genres, titles


def excluded_from_catalog(keys, genres, exclusions):
    excluded_genres, excluded_titles = exclusions
    return bool(keys & excluded_titles or any(normalize(genre) in excluded_genres for genre in genres))


def https_url(value):
    if (not isinstance(value, str) or not value.startswith("https://")
            or any(c.isspace() or c == "\\" for c in value)):
        return None
    try:
        url = urlsplit(value)
        if url.scheme != "https" or not url.hostname or url.netloc.lower() != url.hostname:
            return None
    except ValueError:
        return None
    return url


def direct_link(value):
    url = https_url(value)
    if not url:
        return False
    host = url.hostname
    if host in {"www.ivi.ru", "www.amediateka.ru"}:
        host = host[4:]
    pattern = PROVIDER_PATHS.get(host)
    redirect = any(key.lower() in {"url", "redirect", "redirect_uri", "return", "next", "target"}
                   for key, _ in parse_qsl(url.query))
    return bool(pattern and not redirect and "%" not in url.path
                and not {".", ".."}.intersection(url.path.split("/"))
                and re.fullmatch(pattern, url.path.rstrip("/")))


@dataclass
class Movie:
    raw: dict
    sources: dict[str, str]
    title: str
    year: int
    aliases: set[str]
    genres: list[str]

    @property
    def slug(self):
        primary = self.raw["source_url"]
        return "catalog-" + sha256(primary.encode("utf-8")).hexdigest()[:24]

    @property
    def keys(self):
        return {(alias, self.year) for alias in self.aliases}


def load_movies(path):
    rows = read_json(path)
    if not isinstance(rows, list):
        raise ValueError("The dataset must be a JSON array")
    exclusions = load_exclusions()
    movies, stats = [], Counter(input=len(rows), excluded_content=0, excluded_year=0)
    for row in rows:
        if not isinstance(row, dict):
            stats["invalid"] += 1
            continue
        if row.get("merge_status") == "pending_review":
            stats["pending_review"] += 1
            continue
        source_urls = row.get("source_urls") or {row.get("source"): row.get("source_url")}
        title, year = clean(row.get("title")), row.get("year")
        valid_provenance = isinstance(source_urls, dict) and all(
            source in HOSTS and (url := https_url(value)) and url.hostname == HOSTS[source]
            and url.path.strip("/") and not url.query and not url.fragment
            for source, value in source_urls.items()
        )
        if not (valid_provenance and row.get("source_url") in source_urls.values()
                and title and type(year) is int and 1 <= year <= 9999):
            stats["invalid"] += 1
            continue
        aliases = {normalize(value) for value in [
            title, row.get("original_title"), *(row.get("title_aliases") or [])
        ]} - {""}
        genres = {}
        for value in row.get("genres") or []:
            name = clean(value)
            if name:
                genres.setdefault(name.casefold(), name[0].upper() + name[1:])
        movie = Movie(row, source_urls, title, year, aliases, list(genres.values()))
        if excluded_from_catalog(movie.keys, movie.genres, exclusions):
            stats["excluded_content"] += 1
            continue
        if not CATALOG_MIN_YEAR <= year <= CATALOG_MAX_YEAR:
            stats["excluded_year"] += 1
            continue
        movies.append(movie)
        stats["missing_poster"] += not clean(row.get("poster_url"))
        stats["missing_description"] += not clean(row.get("description"))
        for link in row.get("watch_links") or []:
            stats["direct_link_candidates" if direct_link(link.get("url")) else "other_links"] += 1
        stats["offers_without_link"] += len(row.get("offers_without_link", []))
        stats["unresolved_links"] += len(row.get("unresolved_watch_links", []))
    return movies, stats


def default_dataset():
    merged = DATA / "merged_data" / "movies.json"
    return merged if merged.is_file() else DATA / "kinocheck_data" / "movies.json"


def read_rights(path):
    document = read_json(path) if path else {}
    if not isinstance(document, dict) or set(document) - {"sources", "ru_links", "ru_source_links"}:
        raise ValueError("Invalid rights file")
    rights = {}
    for source, grant in document.get("sources", {}).items():
        fields = grant.get("fields")
        if (source not in HOSTS or not clean(grant.get("evidence")) or not isinstance(fields, list)
                or set(fields) - RIGHTS_FIELDS):
            raise ValueError(f"Invalid rights statement for {source}")
        rights[source] = set(fields)
    links = {}
    for url, review in document.get("ru_links", {}).items():
        checked = verified_at(review.get("verified_at"))
        if not direct_link(url) or checked is None:
            raise ValueError(f"Invalid RU link review for {url}")
        links[url] = checked
    ru_sources = document.get("ru_source_links", {})
    for source, evidence in ru_sources.items():
        if "watch_links" not in rights.get(source, ()) or not clean(evidence):
            raise ValueError(f"Invalid RU link provenance for {source}")
    return rights, links, ru_sources


def verified_at(value):
    try:
        date = datetime.fromisoformat(clean(value))
    except ValueError:
        return None
    return date if date.tzinfo is not None and date <= datetime.now(timezone.utc) else None


def permitted(movie, rights, field):
    return all(field in rights.get(source, ()) for source in movie.sources)


def catalog_connection():
    from app.config import database_conninfo
    import psycopg
    from psycopg.rows import dict_row

    return psycopg.connect(database_conninfo(), row_factory=dict_row)


def catalog_rows(connection):
    return connection.execute("""
        SELECT id, slug, title, release_year FROM public.movies ORDER BY id
    """).fetchall()


def catalog_keys(row):
    return {(normalize(value), row["release_year"]) for value in (row["title"], row["slug"])}


def approved_metadata(movie, rights):
    description = clean(movie.raw.get("description")) or None
    poster = movie.raw.get("poster_url")
    rating = movie.raw.get("external_rating")
    return (
        description if permitted(movie, rights, "description") else None,
        poster if permitted(movie, rights, "poster") and https_url(poster) else None,
        rating if permitted(movie, rights, "rating") and type(rating) in (int, float)
        and math.isfinite(rating) and 0 <= rating <= 10 else None,
    )


def upsert_movie(connection, movie, existing, rights, links, ru_sources, genres, stats):
    description, poster, rating = approved_metadata(movie, rights)
    if existing:
        movie_id = existing["id"]
        if any(value is not None for value in (description, poster, rating)):
            stats["metadata_updated"] += connection.execute("""
                UPDATE public.movies
                SET description = COALESCE(description, %(description)s::text),
                    poster = COALESCE(poster, %(poster)s::text),
                    external_rating = COALESCE(external_rating, %(rating)s::numeric)
                WHERE id = %(id)s
                  AND ((description IS NULL AND %(description)s::text IS NOT NULL)
                    OR (poster IS NULL AND %(poster)s::text IS NOT NULL)
                    OR (external_rating IS NULL AND %(rating)s::numeric IS NOT NULL))
            """, dict(id=movie_id, description=description, poster=poster, rating=rating)).rowcount
        stats["existing"] += 1
        result = existing
    else:
        result = connection.execute("""
            INSERT INTO public.movies (slug, title, release_year, description, poster, external_rating)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id, slug, title, release_year
        """, (movie.slug, movie.title, movie.year, description, poster, rating)).fetchone()
        movie_id = result["id"]
        stats["inserted"] += 1

    for url in movie.sources.values():
        connection.execute("""
            INSERT INTO public.catalog_movie_sources (source_url, movie_id) VALUES (%s, %s)
            ON CONFLICT (source_url) DO NOTHING
        """, (url, movie_id))

    for name in movie.genres:
        key = name.lower()
        if key not in genres:
            genres[key] = connection.execute("""
                INSERT INTO public.genres (name, position)
                SELECT %s, COALESCE(max(position), 0) + 1 FROM public.genres RETURNING id
            """, (name,)).fetchone()["id"]
        connection.execute("""
            INSERT INTO public.movie_genres (movie_id, genre_id, position)
            SELECT %s, %s, COALESCE(max(position), 0) + 1
            FROM public.movie_genres WHERE movie_id = %s
            ON CONFLICT (movie_id, genre_id) DO NOTHING
        """, (movie_id, genres[key], movie_id))

    for link in movie.raw.get("watch_links") or []:
        url, source = link.get("url"), link.get("source") or movie.raw["source"]
        provider = clean(link.get("provider"))
        if (not direct_link(url) or source not in movie.sources or not provider
                or "watch_links" not in rights.get(source, ()) or link.get("country") not in (None, "RU")):
            continue
        checked = links.get(url)
        if checked is None and (link.get("country") == "RU" or source in ru_sources):
            checked = verified_at(link.get("last_checked_at"))
        if checked is None:
            stats["links_without_verified_date_or_region"] += 1
            continue
        stats["links_written"] += connection.execute("""
            INSERT INTO public.watch_links (movie_id, provider_name, url, region_code, source, verified_at)
            VALUES (%s, %s, %s, 'RU', %s, %s)
            ON CONFLICT (movie_id, region_code, url) DO UPDATE
                SET verified_at = EXCLUDED.verified_at
                WHERE EXCLUDED.verified_at > watch_links.verified_at
        """, (movie_id, provider, url, source, checked)).rowcount
    return result


def apply_import(connection, movies, rights, links, ru_sources, limit, stats):
    connection.execute("""
        LOCK TABLE public.movies, public.catalog_movie_sources, public.genres,
                   public.movie_genres, public.watch_links IN SHARE ROW EXCLUSIVE MODE
    """)
    existing = {row["id"]: row for row in catalog_rows(connection)}
    by_slug = {row["slug"]: row["id"] for row in existing.values()}
    by_key = defaultdict(set)
    for row in existing.values():
        for key in catalog_keys(row):
            by_key[key].add(row["id"])
    by_url = {row["source_url"]: row["movie_id"] for row in connection.execute(
        "SELECT source_url, movie_id FROM public.catalog_movie_sources"
    )}
    genres = {row["key"]: row["id"] for row in connection.execute(
        "SELECT lower(name) AS key, id FROM public.genres"
    )}
    dataset_keys = Counter(key for movie in movies for key in movie.keys)
    dataset_urls = Counter(url for movie in movies for url in movie.sources.values())
    result = []
    for movie in movies:
        known = {by_url[url] for url in movie.sources.values() if url in by_url}
        if movie.slug in by_slug:
            known.add(by_slug[movie.slug])
        unique_keys = {key for key in movie.keys if dataset_keys[key] == 1}
        matched = known or set().union(*(by_key[key] for key in unique_keys))
        primary_key = (normalize(movie.title), movie.year)
        ambiguous_match = not known and (
            dataset_keys[primary_key] > 1
            or any(by_key[key] - matched for key in movie.keys - unique_keys)
        )
        if (len(matched) > 1 or any(dataset_urls[url] > 1 for url in movie.sources.values())
                or ambiguous_match
                or any(existing[mid]["release_year"] != movie.year for mid in matched)):
            stats["identity_review"] += 1
            continue
        if not permitted(movie, rights, "metadata"):
            continue
        row = upsert_movie(connection, movie, existing[next(iter(matched))] if matched else None,
                           rights, links, ru_sources, genres, stats)
        existing[row["id"]] = row
        by_slug[row["slug"]] = row["id"]
        for key in unique_keys:
            by_key[key].add(row["id"])
        for url in movie.sources.values():
            by_url[url] = row["id"]
        result.append(row)
        if limit and len(result) == limit:
            break
    if limit and len(result) != limit:
        raise ValueError(f"Only {len(result)} eligible records for a pilot of {limit}; rolled back")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=default_dataset())
    parser.add_argument("--rights", type=Path)
    phase = parser.add_mutually_exclusive_group()
    phase.add_argument("--pilot", action="store_true", help="Import 20 eligible records")
    phase.add_argument("--full", action="store_true", help="Import all eligible records after pilot checks")
    args = parser.parse_args()
    try:
        movies, stats = load_movies(args.dataset)
        rights, links, ru_sources = read_rights(args.rights)
        stats["rights_approved"] = sum(permitted(movie, rights, "metadata") for movie in movies)
        stats["rights_unconfirmed"] = len(movies) - stats["rights_approved"]
        stats["pending_review"] += 0
        print(json.dumps(dict(sorted(stats.items())), ensure_ascii=False), flush=True)
        if args.pilot or args.full:
            if not stats["rights_approved"]:
                parser.error("No records have documented metadata reuse rights")
            with catalog_connection() as connection:
                result = apply_import(connection, movies, rights, links, ru_sources,
                                      20 if args.pilot else None, stats)
            print(json.dumps({"processed": len(result), "changes": dict(stats),
                              "pilot": result if args.pilot else []}, ensure_ascii=False))
    except (ValueError, OSError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
