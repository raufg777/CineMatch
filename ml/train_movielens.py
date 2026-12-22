"""Evaluate and build the school project's item-to-item MovieLens artifact."""

import argparse
from collections import Counter, defaultdict
import csv
from dataclasses import replace
from datetime import datetime, timezone
import json
from pathlib import Path

from cinematch_ml.collaborative import HistoricalRating, MovieKey, fit_collaborative, save_model
from cinematch_ml.recommendations import CatalogMovie, recommend

from import_catalog import DATA, catalog_connection


ARTIFACT_DIR = DATA.parent.parent / "artifacts"


def catalog_features() -> dict[int, CatalogMovie]:
    with catalog_connection() as connection:
        rows = connection.execute("""
            SELECT m.id, m.slug,
                   ARRAY(SELECT mg.genre_id FROM public.movie_genres mg WHERE mg.movie_id = m.id) AS genre_ids
            FROM public.movies m
        """)
        return {row["id"]: CatalogMovie(row["id"], row["slug"], tuple(row["genre_ids"])) for row in rows}


def read_mapping(path: Path, catalogue: dict[int, CatalogMovie]) -> tuple[dict[int, MovieKey], int]:
    mapping = {}
    movie_ids = set()
    with path.open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    for row in rows:
        if row["status"] not in {"matched_title_year", "matched_imdb"}:
            continue
        movie_id, movielens_id = int(row["cinematch_movie_id"]), int(row["movielens_movie_id"])
        film = catalogue.get(movie_id)
        if film is None or film.slug != row["cinematch_slug"]:
            raise ValueError(f"Stale confirmed match for MovieLens movie {movielens_id}; rebuild the crosswalk")
        if movie_id in movie_ids or movielens_id in mapping:
            raise ValueError(f"Confirmed mapping is not one-to-one at MovieLens movie {movielens_id}")
        mapping[movielens_id] = (movie_id, film.slug)
        movie_ids.add(movie_id)
    return mapping, len(rows)


def read_ratings(path: Path) -> list[HistoricalRating]:
    with path.open(encoding="utf-8-sig", newline="") as file:
        return [HistoricalRating(int(row["userId"]), int(row["movieId"]), float(row["rating"]),
                                 int(row["timestamp"])) for row in csv.DictReader(file)]


def temporal_split(ratings: list[HistoricalRating]) -> tuple[list[HistoricalRating], list[HistoricalRating], int]:
    stamps = sorted(rating.timestamp for rating in ratings)
    if not stamps:
        raise ValueError("The ratings dataset is empty")
    cutoff = stamps[len(stamps) * 4 // 5]
    train = [rating for rating in ratings if rating.timestamp < cutoff]
    test = [rating for rating in ratings if rating.timestamp >= cutoff]
    if not train or not test:
        raise ValueError("The dataset needs ratings on both sides of the time cutoff")
    return train, test, cutoff


def evaluate(
    train: list[HistoricalRating],
    test: list[HistoricalRating],
    mapping: dict[int, MovieKey],
    catalogue: dict[int, CatalogMovie],
    k: int,
) -> dict:
    model = fit_collaborative(train, mapping)
    histories: dict[int, dict[int, int]] = defaultdict(dict)
    relevant: dict[int, set[int]] = defaultdict(set)
    train_counts = Counter(rating.movie_id for rating in train if rating.movie_id in mapping)
    for rating in train:
        if rating.movie_id in mapping:
            histories[rating.user_id][mapping[rating.movie_id][0]] = int(rating.value * 2)
    for rating in test:
        if rating.value >= 4 and rating.movie_id in mapping:
            movie_id = mapping[rating.movie_id][0]
            if movie_id not in histories.get(rating.user_id, {}):
                relevant[rating.user_id].add(movie_id)
    movies = [replace(catalogue[key[0]], popularity=train_counts[movie_id], external_rating=None)
              for movie_id, key in mapping.items()]
    popular = sorted(movies, key=lambda movie: (-movie.popularity, movie.slug))
    if not relevant:
        raise ValueError("No held-out relevant films in the confirmed mapping")
    totals = {name: [0.0, 0.0] for name in ("popular", "content", "hybrid")}
    hybrid_users = 0
    for user_id, target in relevant.items():
        seen = histories.get(user_id, {})
        content = recommend(movies, seen, k)
        hybrid = recommend(movies, seen, k, collaborative=model)
        hybrid_users += hybrid.strategy == "hybrid"
        predictions = {
            "popular": [movie for movie in popular if movie.id not in seen][:k],
            "content": content.items,
            "hybrid": hybrid.items,
        }
        for name, ranked in predictions.items():
            hits = sum(movie.id in target for movie in ranked)
            totals[name][0] += hits / k
            totals[name][1] += hits / len(target)
    return {
        "k": k,
        "evaluated_users": len(relevant),
        "held_out_relevant_pairs": sum(map(len, relevant.values())),
        "users_with_hybrid_signal": hybrid_users,
        "metrics": {name: {"precision": precision / len(relevant), "recall": recall / len(relevant)}
                    for name, (precision, recall) in totals.items()},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ratings", type=Path, default=DATA / "movielens" / "ratings.csv")
    parser.add_argument("--mapping", type=Path, default=DATA.parent / "movielens_map.csv")
    parser.add_argument("--output", type=Path, default=ARTIFACT_DIR / "movielens_similarity.npz")
    parser.add_argument("--report", type=Path, default=ARTIFACT_DIR / "movielens_report.json")
    parser.add_argument("--k", type=int, default=10)
    args = parser.parse_args()
    if args.k < 1:
        parser.error("--k must be positive")
    catalogue = catalog_features()
    mapping, movie_count = read_mapping(args.mapping, catalogue)
    if not mapping:
        parser.error("No confirmed and current mappings")
    ratings = read_ratings(args.ratings)
    train, test, cutoff = temporal_split(ratings)
    report = evaluate(train, test, mapping, catalogue, args.k)
    full_model = fit_collaborative(ratings, mapping)
    report.update({
        "catalogue_movies": len(catalogue),
        "movielens_movies": movie_count,
        "confirmed_movies": len(mapping),
        "confirmed_movies_with_ratings": len({rating.movie_id for rating in ratings} & mapping.keys()),
        "ratings": len(ratings),
        "mapped_ratings": sum(rating.movie_id in mapping for rating in ratings),
        "train_events": len(train),
        "test_events": len(test),
        "mapped_train_events": sum(rating.movie_id in mapping for rating in train),
        "mapped_test_events": sum(rating.movie_id in mapping for rating in test),
        "cutoff_utc": datetime.fromtimestamp(cutoff, timezone.utc).isoformat(),
        "model_item_pairs": full_model.similarity.nnz // 2,
    })
    save_model(args.output, full_model)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    encoded = json.dumps(report, indent=2)
    args.report.write_text(encoded + "\n", encoding="utf-8")
    print(encoded)


if __name__ == "__main__":
    main()
