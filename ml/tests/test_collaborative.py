from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from scipy.sparse import csr_matrix

from cinematch_ml.collaborative import CollaborativeModel, HistoricalRating, fit_collaborative, load_model, save_model
from cinematch_ml.recommendations import CatalogMovie, recommend


class CollaborativeTest(unittest.TestCase):
    def test_strong_dislike_demotes_only_candidates_with_positive_collaborative_similarity(self):
        movies = [CatalogMovie(1, "liked-but-unmapped", (1,)), CatalogMovie(2, "disliked", (1,)),
                  CatalogMovie(3, "related", (1,), popularity=10),
                  CatalogMovie(4, "unmapped", (1,)), CatalogMovie(5, "inversely-related", (1,))]
        model = CollaborativeModel({(2, "disliked"): 0, (3, "related"): 1, (5, "inversely-related"): 2},
                                   csr_matrix([[0, 0.8, -0.5], [0.8, 0, 0], [-0.5, 0, 0]]))
        page = recommend(movies, {1: 10, 2: 1}, 5, collaborative=model)
        self.assertEqual(page.strategy, "hybrid")
        self.assertEqual([film.id for film in page.items], [5, 4, 3])
        self.assertEqual([film.id for film in recommend(movies, {1: 10, 2: 6}, 5, collaborative=model).items],
                         [3, 5, 4])

    def test_similarity_uses_only_co_raters_in_dot_product_and_norms(self):
        mapping = {10: (1, "a"), 20: (2, "b"), 30: (3, "c")}
        observations = [HistoricalRating(user, movie, score, 1) for user, movie, score in [
            (1, 10, 5), (1, 20, 5), (1, 99, 1),
            (2, 10, 4), (2, 20, 4), (2, 99, 1),
            (3, 10, 1), (3, 30, 5), (3, 99, 4),
        ]]
        model = fit_collaborative(observations, mapping, min_common=2, shrinkage=2)
        self.assertAlmostEqual(model.similarity[0, 1], 0.5)
        scores = model.scores([((1, "a"), 7)], [(2, "b"), (3, "c"), (2, "stale-slug")])
        self.assertAlmostEqual(scores[0], 0.75)
        self.assertTrue(np.isnan(scores[1:]).all())

    def test_zero_residual_is_still_an_observation(self):
        mapping = {10: (1, "a"), 20: (2, "b")}
        observations = [HistoricalRating(user, movie, score, 1) for user, movie, score in [
            (1, 10, 3), (1, 20, 3), (2, 10, 5), (2, 20, 5), (2, 99, 2),
        ]]
        self.assertAlmostEqual(fit_collaborative(observations, mapping, min_common=2).similarity[0, 1], 2 / 12)
        neutral = fit_collaborative(observations[:2], mapping, min_common=1)
        self.assertTrue(np.isnan(neutral.scores([((1, "a"), 7)], [(2, "b")])[0]))

    def test_negative_evidence_and_unmapped_candidates_are_distinct(self):
        movies = [CatalogMovie(1, "rated", (1,)), CatalogMovie(2, "mapped", (1,)),
                  CatalogMovie(3, "unmapped", (1,))]
        model = CollaborativeModel({(1, "rated"): 0, (2, "mapped"): 1},
                                   csr_matrix([[0, -1], [-1, 0]]))
        self.assertEqual([movie.id for movie in recommend(movies, {1: 8}, 5).items], [2, 3])
        hybrid = recommend(movies, {1: 8}, 5, collaborative=model)
        self.assertEqual(hybrid.strategy, "hybrid")
        self.assertEqual([movie.id for movie in hybrid.items], [3, 2])

    def test_round_trip_keeps_neutral_evidence_and_keys(self):
        model = CollaborativeModel({(9, "first"): 0, (18, "second"): 1},
                                   csr_matrix(([0.0, 0.0], ([0, 1], [1, 0])), shape=(2, 2)))
        with TemporaryDirectory() as folder:
            path = Path(folder) / "model.npz"
            self.assertIsNone(load_model(path))
            save_model(path, model)
            restored = load_model(path)
            self.assertIsNotNone(restored)
            self.assertEqual(restored.columns, model.columns)
            self.assertEqual(restored.scores([((9, "first"), 7)], [(18, "second")]).tolist(), [0.5])
