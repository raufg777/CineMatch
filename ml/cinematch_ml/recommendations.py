from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

import numpy as np
from numpy.typing import NDArray
from sklearn.neighbors import NearestNeighbors

from .collaborative import CollaborativeModel


Strategy = Literal["content", "hybrid", "genres", "popularity"]
COLLABORATIVE_WEIGHT = 0.25


@dataclass(frozen=True)
class CatalogMovie:
    id: int
    slug: str
    genre_ids: tuple[int, ...]
    popularity: Decimal | float | None = None
    external_rating: Decimal | float | None = None


@dataclass(frozen=True)
class Recommendations:
    items: tuple[CatalogMovie, ...]
    total: int
    strategy: Strategy


def build_genre_vectors(movies: Sequence[CatalogMovie]) -> tuple[dict[int, int], NDArray[np.float64]]:
    genre_ids = sorted({genre for movie in movies for genre in movie.genre_ids})
    vocabulary = {genre: column for column, genre in enumerate(genre_ids)}
    vectors = np.zeros((len(movies), len(vocabulary)), dtype=np.float64)
    for row, movie in enumerate(movies):
        vectors[row, [vocabulary[genre] for genre in movie.genre_ids]] = 1.0
    return vocabulary, vectors


def _fallback_order(movie: CatalogMovie):
    popularity = movie.popularity
    rating = movie.external_rating
    return (popularity is None, -(popularity or 0), rating is None, -(rating or 0), movie.slug, movie.id)


def recommend(
    movies: Sequence[CatalogMovie],
    ratings: Mapping[int, int],
    k: int,
    *,
    preferred_genres: Collection[int] = (),
    offset: int = 0,
    collaborative: CollaborativeModel | None = None,
) -> Recommendations:
    candidates = sorted(
        (row for row, movie in enumerate(movies) if movie.id not in ratings),
        key=lambda row: _fallback_order(movies[row]),
    )
    if not candidates:
        return Recommendations((), 0, "popularity")

    positive = [(row, ratings[movie.id]) for row, movie in enumerate(movies)
                if ratings.get(movie.id, 0) >= 7]
    if positive:
        _, vectors = build_genre_vectors(movies)
        rows, weights = zip(*positive)
        profile = np.average(vectors[list(rows)], axis=0, weights=weights)
        if np.any(profile):
            total = len(candidates)
            page_size = min(k, total - offset)
            if page_size <= 0:
                return Recommendations((), total, "content")
            model = NearestNeighbors(metric="cosine", algorithm="brute")
            model.fit(vectors[candidates])
            # Retrieve every distance so equal-distance movies keep the same order across pages.
            distances, neighbors = model.kneighbors(profile.reshape(1, -1), n_neighbors=total)
            scores = np.clip(1 - distances[0], 0, 1)
            strategy: Strategy = "content"
            if collaborative is not None:
                seeds = [((movies[row].id, movies[row].slug), weight) for row, weight in positive]
                candidate_keys = [(movies[candidates[index]].id, movies[candidates[index]].slug)
                                  for index in neighbors[0]]
                collaborative_scores = collaborative.scores(seeds, candidate_keys)
                available = np.isfinite(collaborative_scores)
                if np.any(available):
                    scores[available] = ((1 - COLLABORATIVE_WEIGHT) * scores[available]
                                         + COLLABORATIVE_WEIGHT * collaborative_scores[available])
                    strategy = "hybrid"
                dislikes = [((movie.id, movie.slug), 4 - ratings[movie.id]) for movie in movies
                            if 1 <= ratings.get(movie.id, 0) <= 3]
                if dislikes:
                    related = collaborative.scores(dislikes, candidate_keys)
                    # The model maps signed similarities to [0, 1]; 0.5 is neutral.
                    penalty = np.maximum(2 * related - 1, 0)
                    affected = np.isfinite(penalty) & (penalty > 0)
                    if np.any(affected):
                        scores[affected] -= COLLABORATIVE_WEIGHT * penalty[affected]
                        strategy = "hybrid"
            order = np.lexsort((neighbors[0], -scores))
            selected = neighbors[0][order[offset:offset + page_size]]
            return Recommendations(tuple(movies[candidates[index]] for index in selected), total, strategy)

    preferred = set(preferred_genres)
    genre_matches = [row for row in candidates if preferred.intersection(movies[row].genre_ids)]
    fallback = genre_matches or candidates
    page_size = max(0, min(k, len(fallback) - offset))
    selected = fallback[offset:offset + page_size]
    return Recommendations(
        tuple(movies[row] for row in selected), len(fallback), "genres" if genre_matches else "popularity",
    )
