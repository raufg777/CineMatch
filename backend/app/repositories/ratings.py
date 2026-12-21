from uuid import UUID

from psycopg import Connection
from psycopg.rows import DictRow

from ..schemas import SavedRating


def save_rating(connection: Connection[DictRow], user_id: UUID, slug: str, value: int) -> SavedRating | None:
    # Serialize writes to one movie so each returned average includes its own write
    # and all earlier rating transactions for that movie.
    movie = connection.execute(
        "SELECT id FROM public.movies WHERE slug = %s FOR NO KEY UPDATE", (slug,),
    ).fetchone()
    if movie is None:
        return None

    saved = connection.execute("""
        INSERT INTO public.ratings (user_id, movie_id, value) VALUES (%s, %s, %s)
        ON CONFLICT (user_id, movie_id) DO UPDATE
        SET value = EXCLUDED.value, updated_at = clock_timestamp()
        RETURNING value
    """, (user_id, movie["id"], value)).fetchone()
    aggregate = connection.execute(
        "SELECT avg(value) AS average FROM public.ratings WHERE movie_id = %s", (movie["id"],),
    ).fetchone()
    return SavedRating(slug=slug, value=saved["value"], averageRating=aggregate["average"])
