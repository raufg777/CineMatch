from uuid import UUID

from psycopg import Connection, sql
from psycopg.rows import DictRow


def get_account(connection: Connection[DictRow], user_id: UUID) -> DictRow | None:
    return connection.execute("""
        SELECT u.name, u.email,
            ARRAY(SELECT g.name FROM public.user_genres AS ug
                  JOIN public.genres AS g ON g.id = ug.genre_id
                  WHERE ug.user_id = u.id ORDER BY g.position) AS genres,
            ARRAY(SELECT m.slug FROM public.favorites AS f
                  JOIN public.movies AS m ON m.id = f.movie_id
                  WHERE f.user_id = u.id ORDER BY f.added_at, m.slug) AS favorites,
            ARRAY(SELECT m.slug FROM public.watch_later AS w
                  JOIN public.movies AS m ON m.id = w.movie_id
                  WHERE w.user_id = u.id ORDER BY w.added_at, m.slug) AS "watchLater",
            COALESCE((SELECT jsonb_object_agg(m.slug, r.value) FROM public.ratings AS r
                      JOIN public.movies AS m ON m.id = r.movie_id
                      WHERE r.user_id = u.id), '{}'::jsonb) AS ratings
        FROM public.users AS u WHERE u.id = %s
    """, (user_id,)).fetchone()


def replace_genres(connection: Connection[DictRow], user_id: UUID, genres: list[str]) -> list[str] | None:
    # Concurrent replacements for one account must not interleave.
    connection.execute("SELECT id FROM public.users WHERE id = %s FOR NO KEY UPDATE", (user_id,))
    rows = connection.execute("""
        SELECT id, name FROM public.genres
        WHERE name = ANY(%s) ORDER BY position FOR KEY SHARE
    """, (genres,)).fetchall()
    if len(rows) != len(genres):
        return None

    connection.execute("DELETE FROM public.user_genres WHERE user_id = %s", (user_id,))
    if rows:
        connection.execute("""
            INSERT INTO public.user_genres (user_id, genre_id)
            SELECT %s, unnest(%s::integer[])
        """, (user_id, [row["id"] for row in rows]))
    return [row["name"] for row in rows]


def set_saved_film(
    connection: Connection[DictRow], user_id: UUID, table: str, slug: str, saved: bool,
) -> bool:
    movie = connection.execute(
        "SELECT id FROM public.movies WHERE slug = %s FOR KEY SHARE", (slug,),
    ).fetchone()
    if movie is None:
        return False

    params = (user_id, movie["id"])
    identifier = sql.Identifier("public", table)
    if saved:
        connection.execute(sql.SQL("""
            INSERT INTO {} (user_id, movie_id) VALUES (%s, %s)
            ON CONFLICT (user_id, movie_id) DO NOTHING
        """).format(identifier), params)
    else:
        connection.execute(sql.SQL("DELETE FROM {} WHERE user_id = %s AND movie_id = %s").format(identifier), params)
    return True
