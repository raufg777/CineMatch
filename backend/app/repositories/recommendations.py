from os import environ
from pathlib import Path
from uuid import UUID

from cinematch_ml.recommendations import CatalogMovie, recommend
from psycopg import Connection
from psycopg.rows import DictRow

from ..schemas import RecommendationPage, RecommendedMovie
from .catalog import get_movies_by_ids


def _collaborative():
    default = Path(__file__).resolve().parents[3] / "ml" / "artifacts" / "movielens_similarity.npz"
    path = Path(environ.get("CINEMATCH_COLLABORATIVE_PATH", default))
    if not path.is_file():
        return {}
    from cinematch_ml.collaborative import load_model

    return {"collaborative": load_model(path)}


def get_recommendations(
    connection: Connection[DictRow], user_id: UUID, limit: int, offset: int,
) -> RecommendationPage:
    rows = connection.execute("""
        SELECT m.id, m.slug, m.popularity, m.external_rating, r.value,
               ARRAY(SELECT mg.genre_id FROM public.movie_genres AS mg
                     WHERE mg.movie_id = m.id) AS genre_ids
        FROM public.movies AS m
        LEFT JOIN public.ratings AS r ON r.movie_id = m.id AND r.user_id = %s
    """, (user_id,)).fetchall()
    movies = [
        CatalogMovie(row["id"], row["slug"], tuple(row["genre_ids"]), row["popularity"], row["external_rating"])
        for row in rows
    ]
    ratings = {row["id"]: row["value"] for row in rows if row["value"] is not None}
    preferred_genres = {row["genre_id"] for row in connection.execute(
        "SELECT genre_id FROM public.user_genres WHERE user_id = %s", (user_id,),
    )}
    result = recommend(movies, ratings, limit, preferred_genres=preferred_genres, offset=offset, **_collaborative())
    cards = get_movies_by_ids(connection, [movie.id for movie in result.items])
    return RecommendationPage(
        items=[RecommendedMovie(id=movie.id, slug=movie.slug, movie=cards[movie.id]) for movie in result.items],
        total=result.total,
        strategy=result.strategy,
    )
