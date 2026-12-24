"""Item similarities from co-rated MovieLens observations."""

from collections import defaultdict
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from functools import lru_cache
import logging
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import BadZipFile

import numpy as np
from numpy.typing import NDArray
from scipy.sparse import csr_matrix


MovieKey = tuple[int, str]


@dataclass(frozen=True)
class HistoricalRating:
    user_id: int
    movie_id: int
    value: float
    timestamp: int


@dataclass
class CollaborativeModel:
    columns: dict[MovieKey, int]
    similarity: csr_matrix

    def scores(
        self, seeds: Sequence[tuple[MovieKey, int]], candidates: Sequence[MovieKey],
    ) -> NDArray[np.float64]:
        totals = np.zeros(len(self.columns), dtype=np.float64)
        weights = np.zeros_like(totals)
        for key, weight in seeds:
            column = self.columns.get(key)
            if column is None:
                continue
            neighbors = self.similarity.getrow(column)
            totals[neighbors.indices] += weight * neighbors.data
            weights[neighbors.indices] += weight
        scores = np.full(len(candidates), np.nan, dtype=np.float64)
        for index, key in enumerate(candidates):
            column = self.columns.get(key)
            if column is not None and weights[column] > 0:
                scores[index] = (1 + np.clip(totals[column] / weights[column], -1, 1)) / 2
        return scores


def fit_collaborative(
    ratings: Sequence[HistoricalRating],
    mapping: Mapping[int, MovieKey],
    *,
    min_common: int = 3,
    shrinkage: float = 10,
) -> CollaborativeModel:
    movie_ids = sorted(mapping)
    movie_columns = {movie_id: index for index, movie_id in enumerate(movie_ids)}
    columns = {mapping[movie_id]: index for movie_id, index in movie_columns.items()}
    totals: dict[int, float] = defaultdict(float)
    counts: dict[int, int] = defaultdict(int)
    for rating in ratings:
        totals[rating.user_id] += rating.value
        counts[rating.user_id] += 1
    users = {user_id: row for row, user_id in enumerate(counts)}
    rows, cols, residuals = [], [], []
    for rating in ratings:
        column = movie_columns.get(rating.movie_id)
        if column is not None:
            rows.append(users[rating.user_id])
            cols.append(column)
            residuals.append(rating.value - totals[rating.user_id] / counts[rating.user_id])
    shape = (len(users), len(columns))
    centered = csr_matrix((residuals, (rows, cols)), shape=shape, dtype=np.float64)
    observed = csr_matrix((np.ones(len(rows), dtype=np.int32), (rows, cols)), shape=shape)

    # Both norms use the same co-raters as the dot product. The observation mask also
    # retains ratings whose centered value happens to be zero.
    overlap = (observed.T @ observed).tocoo()
    use_pair = (overlap.data >= min_common) & (overlap.row != overlap.col)
    left, right, common = overlap.row[use_pair], overlap.col[use_pair], overlap.data[use_pair]
    if not left.size:
        return CollaborativeModel(columns, csr_matrix((len(columns), len(columns)), dtype=np.float64))
    squares = (centered.power(2).T @ observed).tocsr()
    numerator = (centered.T @ centered).tocsr()
    norm = np.sqrt(np.asarray(squares[left, right]).ravel() * np.asarray(squares[right, left]).ravel())
    valid = norm > 0
    if not np.any(valid):
        return CollaborativeModel(columns, csr_matrix((len(columns), len(columns)), dtype=np.float64))
    left, right, common = left[valid], right[valid], common[valid]
    similarity = np.asarray(numerator[left, right]).ravel() / norm[valid] * (common / (common + shrinkage))
    matrix = csr_matrix((np.clip(similarity, -1, 1), (left, right)), shape=(len(columns), len(columns)))
    return CollaborativeModel(columns, matrix)


def save_model(path: Path, model: CollaborativeModel) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    keys = sorted(model.columns, key=model.columns.__getitem__)
    matrix = model.similarity
    with NamedTemporaryFile(dir=path.parent, suffix=".npz", delete=False) as temporary:
        temp_path = Path(temporary.name)
        try:
            np.savez_compressed(temporary, version=1, ids=[key[0] for key in keys],
                                slugs=np.asarray([key[1] for key in keys], dtype=str),
                                data=matrix.data, indices=matrix.indices, indptr=matrix.indptr)
            temporary.close()
            temp_path.replace(path)
        finally:
            temporary.close()
            temp_path.unlink(missing_ok=True)


@lru_cache(maxsize=1)
def _load_model(path: Path, revision: int) -> CollaborativeModel | None:
    try:
        with np.load(path, allow_pickle=False) as artifact:
            if artifact["version"].item() != 1:
                raise ValueError("Unknown collaborative model version")
            keys = [(int(movie_id), str(slug)) for movie_id, slug in
                    zip(artifact["ids"], artifact["slugs"], strict=True)]
            matrix = csr_matrix((artifact["data"], artifact["indices"], artifact["indptr"]),
                                shape=(len(keys), len(keys)))
            matrix.check_format(full_check=True)
            if len(set(keys)) != len(keys) or not np.isfinite(matrix.data).all() or np.any(np.abs(matrix.data) > 1):
                raise ValueError("Invalid collaborative model")
        return CollaborativeModel({key: column for column, key in enumerate(keys)}, matrix)
    except (OSError, EOFError, BadZipFile, KeyError, ValueError):
        logging.getLogger(__name__).warning("Unavailable MovieLens model at %s", path, exc_info=True)
        return None


def load_model(path: Path) -> CollaborativeModel | None:
    try:
        return _load_model(path, path.stat().st_mtime_ns)
    except OSError:
        return None
