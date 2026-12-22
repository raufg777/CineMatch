from psycopg import Connection, sql
from psycopg.rows import DictRow

from ..schemas import Country, Movie, MovieFilters, MovieList

_MOVIE_COLUMNS = sql.SQL("""
    m.slug AS id, m.title, m.release_year AS year, m.description, m.poster,
    c.name_rus AS country, m.featured_year AS "featuredYear",
    m.external_rating AS "externalRating", m.popularity,
    ARRAY(
        SELECT g.name
        FROM public.movie_genres AS mg
        JOIN public.genres AS g ON g.id = mg.genre_id
        WHERE mg.movie_id = m.id
        ORDER BY mg.position
    ) AS genres,
    (SELECT avg(r.value) FROM public.ratings AS r WHERE r.movie_id = m.id) AS "averageRating",
    COALESCE((
        SELECT jsonb_agg(jsonb_build_object('name', w.provider_name, 'url', w.url)
                         ORDER BY w.provider_name, w.url)
        FROM public.watch_links AS w
        WHERE w.movie_id = m.id AND w.region_code = 'RU' AND w.verified_at <= now()
    ), '[]'::jsonb) AS services
""")

_MOVIE_SOURCE = sql.SQL("""
    FROM public.movies AS m
    LEFT JOIN public.countries AS c ON c.code = m.country_code
""")

_SORT_COLUMNS = {"rating": "external_rating", "popularity": "popularity", "year": "release_year"}

# Use strpos so characters such as % and _ are treated as part of the title.
_FILTER = sql.SQL("""
    WHERE (%(q)s = '' OR strpos(replace(lower(m.title), 'ё', 'е'),
                                 replace(lower(%(q)s), 'ё', 'е')) > 0)
      AND (%(genre)s::text IS NULL OR EXISTS (
          SELECT 1 FROM public.movie_genres AS mg
          JOIN public.genres AS g ON g.id = mg.genre_id
          WHERE mg.movie_id = m.id AND g.name = %(genre)s
      ))
      AND (%(yearFrom)s::smallint IS NULL OR m.release_year >= %(yearFrom)s)
      AND (%(yearTo)s::smallint IS NULL OR m.release_year <= %(yearTo)s)
      AND (%(minRating)s::numeric IS NULL OR m.external_rating >= %(minRating)s)
      AND (%(country)s::text IS NULL OR m.country_code = %(country)s)
""")


def _movie(row: DictRow) -> Movie:
    return Movie.model_validate({key: value for key, value in row.items() if value is not None})


def get_movies(connection: Connection[DictRow], filters: MovieFilters) -> MovieList:
    params = filters.model_dump(exclude={"sort"})
    params["q"] = filters.q.strip()
    order_column = sql.Identifier("m", _SORT_COLUMNS[filters.sort])

    # Keep the page, count and catalog metadata on the same snapshot.
    connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
    rows = connection.execute(
        sql.SQL("SELECT {} {} {} "
                "ORDER BY {} DESC NULLS LAST, m.slug ASC LIMIT %(limit)s OFFSET %(offset)s")
        .format(_MOVIE_COLUMNS, _MOVIE_SOURCE, _FILTER, order_column),
        params,
    ).fetchall()
    count = connection.execute(
        sql.SQL("SELECT count(*) AS total FROM public.movies AS m {} ").format(_FILTER),
        params,
    ).fetchone()
    featured = connection.execute(
        sql.SQL("SELECT {} {} WHERE m.featured_year IS NOT NULL")
        .format(_MOVIE_COLUMNS, _MOVIE_SOURCE)
    ).fetchone()
    country_rows = connection.execute("""
        SELECT c.code, c.name_rus AS name
        FROM public.countries AS c
        WHERE EXISTS (SELECT 1 FROM public.movies AS m WHERE m.country_code = c.code)
    """).fetchall()
    countries = [Country.model_validate(row) for row in country_rows]

    return MovieList(
        items=[_movie(row) for row in rows],
        total=count["total"],
        featured=_movie(featured) if featured is not None else None,
        countries=sorted(countries, key=lambda country: (country.name, country.code)),
    )


def get_movie(connection: Connection[DictRow], slug: str) -> Movie | None:
    row = connection.execute(
        sql.SQL("SELECT {} {} WHERE m.slug = %s").format(_MOVIE_COLUMNS, _MOVIE_SOURCE),
        (slug,),
    ).fetchone()
    return _movie(row) if row is not None else None


def get_movies_by_ids(connection: Connection[DictRow], ids: list[int]) -> dict[int, Movie]:
    if not ids:
        return {}
    rows = connection.execute(
        sql.SQL("SELECT m.id AS movie_id, {} {} WHERE m.id = ANY(%s)")
        .format(_MOVIE_COLUMNS, _MOVIE_SOURCE),
        (ids,),
    )
    return {row["movie_id"]: _movie(row) for row in rows}


def get_genres(connection: Connection[DictRow]) -> list[str]:
    rows = connection.execute("SELECT name FROM public.genres ORDER BY position").fetchall()
    return [row["name"] for row in rows]
