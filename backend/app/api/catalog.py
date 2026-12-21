from typing import Annotated

from fastapi import APIRouter, HTTPException, Query

from ..db import Database
from ..repositories import catalog
from ..schemas import Movie, MovieFilters, MovieList

router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/movies", response_model_exclude_unset=True)
def list_movies(filters: Annotated[MovieFilters, Query()], connection: Database) -> MovieList:
    return catalog.get_movies(connection, filters)


@router.get("/movies/{slug}", response_model_exclude_unset=True)
def movie_detail(slug: str, connection: Database) -> Movie:
    movie = catalog.get_movie(connection, slug)
    if movie is None:
        raise HTTPException(404, detail={"code": "movie_not_found", "message": "Фильм не найден"})
    return movie


@router.get("/genres")
def list_genres(connection: Database) -> list[str]:
    return catalog.get_genres(connection)
