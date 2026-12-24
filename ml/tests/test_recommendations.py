import unittest

import numpy as np

from cinematch_ml.recommendations import CatalogMovie, build_genre_vectors, recommend


class RecommendationsTest(unittest.TestCase):
    def test_multi_hot_vectors_share_one_genre_vocabulary(self):
        movies = [
            CatalogMovie(41, "first", (9, 2, 9)),
            CatalogMovie(19, "second", (5, 2)),
            CatalogMovie(27, "no-genres", ()),
        ]
        vocabulary, vectors = build_genre_vectors(movies)
        self.assertEqual(vocabulary, {2: 0, 5: 1, 9: 2})
        np.testing.assert_array_equal(vectors, [[1, 0, 1], [1, 1, 0], [0, 0, 0]])
        self.assertEqual(build_genre_vectors([])[1].shape, (0, 0))

    def test_cosine_uses_ratings_as_weights_and_excludes_all_rated_movies(self):
        movies = [
            CatalogMovie(11, "watched-drama", (1,)),
            CatalogMovie(51, "watched-comedy", (2,)),
            CatalogMovie(91, "already-rated-low", (1, 2), popularity=100),
            CatalogMovie(120, "both", (1, 2)),
            CatalogMovie(73, "comedy", (2,)),
            CatalogMovie(60, "drama", (1,)),
            CatalogMovie(87, "missing-genres", ()),
        ]
        result = recommend(movies, {11: 7, 51: 10, 91: 6}, k=20, preferred_genres=(1,))
        self.assertEqual(result.strategy, "content")
        self.assertEqual(result.total, 4)
        self.assertEqual([(movie.id, movie.slug) for movie in result.items],
                         [(120, "both"), (73, "comedy"), (60, "drama"), (87, "missing-genres")])
        self.assertEqual(recommend(movies, {11: 10, 51: 7, 91: 6}, k=2).items, (movies[3], movies[5]))

    def test_no_positive_ratings_uses_genre_preferences(self):
        movies = [
            CatalogMovie(10, "watched", (5,)),
            CatalogMovie(20, "matching", (5,)),
            CatalogMovie(30, "popular", (2,), popularity=200),
        ]
        result = recommend(movies, {10: 6}, k=10, preferred_genres=(5,))
        self.assertEqual((result.strategy, result.total, result.items), ("genres", 1, (movies[1],)))

    def test_fallback_is_popularity_then_external_rating_then_slug(self):
        movies = [
            CatalogMovie(1, "rating-only", (1,), external_rating=10),
            CatalogMovie(2, "popular-z", (1,), popularity=20, external_rating=7),
            CatalogMovie(3, "popular-a", (1,), popularity=20, external_rating=7),
            CatalogMovie(4, "popular-unrated", (1,), popularity=20),
            CatalogMovie(5, "no-metrics", (2,)),
        ]
        result = recommend(movies, {}, k=10, preferred_genres=(99,))
        self.assertEqual(result.strategy, "popularity")
        self.assertEqual([movie.id for movie in result.items], [3, 2, 4, 1, 5])
        self.assertEqual(recommend(movies, {}, k=2, offset=1).items, (movies[1], movies[3]))

    def test_zero_profile_falls_back_with_and_without_any_catalog_genres(self):
        liked_genreless = CatalogMovie(5, "liked-but-unclassified", ())
        candidate = CatalogMovie(6, "candidate", ())
        for movies in ([liked_genreless, candidate], [liked_genreless, CatalogMovie(6, "candidate", (1,))]):
            with self.subTest(movies=movies):
                result = recommend(movies, {5: 10}, k=2)
                self.assertEqual((result.strategy, result.items), ("popularity", (movies[1],)))

    def test_empty_catalog_and_all_rated_return_empty(self):
        movie = CatalogMovie(81, "only", (1,))
        self.assertEqual(recommend([], {81: 8}, k=10).total, 0)
        result = recommend([movie], {81: 8}, k=10)
        self.assertEqual((result.total, result.items), (0, ()))

    def test_cosine_ties_have_stable_pagination_and_k_is_bounded(self):
        movies = [
            CatalogMovie(401, "liked", (1,)),
            CatalogMovie(3, "z", (1,), popularity=10),
            CatalogMovie(5, "a", (1,), popularity=10),
            CatalogMovie(7, "more-popular", (1,), popularity=20),
            CatalogMovie(21, "orthogonal", (2,), popularity=100),
        ]
        ratings = {401: 7}
        full = recommend(movies, ratings, k=50)
        self.assertEqual([movie.id for movie in full.items], [7, 5, 3, 21])
        self.assertEqual(recommend(movies, ratings, k=2).items + recommend(movies, ratings, k=2, offset=2).items,
                         full.items)
        self.assertEqual(recommend(movies, ratings, k=50, offset=3).items, (movies[4],))
        self.assertEqual(recommend(movies, ratings, k=50, offset=10).items, ())
        self.assertEqual(recommend(movies, ratings, k=0).items, ())


if __name__ == "__main__":
    unittest.main()
