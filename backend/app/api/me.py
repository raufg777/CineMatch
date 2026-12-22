from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from ..db import Database
from ..repositories import accounts
from ..repositories.ratings import save_rating
from ..repositories.recommendations import get_recommendations
from ..schemas import Account, GenreSelection, RatingInput, RecommendationFilters, RecommendationPage, SavedFilm, SavedRating
from ..security import CurrentUser, current_user, require_origin, unauthorized

router = APIRouter(prefix="/api/me", tags=["account"])


@router.get("")
def me(user_id: CurrentUser, connection: Database) -> Account:
    account = accounts.get_account(connection, user_id)
    if account is None:
        raise unauthorized()
    return Account.model_validate(account)


@router.get("/recommendations", response_model_exclude_unset=True)
def recommendations(
    request: Request,
    connection: Database,
    filters: Annotated[RecommendationFilters, Query()],
) -> RecommendationPage:
    # Set the snapshot before the session lookup, which also reads from PostgreSQL.
    connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
    return get_recommendations(connection, current_user(request, connection), filters.limit, filters.offset)


@router.put("/ratings/{slug}", dependencies=[Depends(require_origin)])
def rate_movie(slug: str, body: RatingInput, user_id: CurrentUser, connection: Database) -> SavedRating:
    rating = save_rating(connection, user_id, slug, body.value)
    if rating is None:
        raise HTTPException(404, detail={"code": "movie_not_found", "message": "Фильм не найден"})
    return rating


@router.put("/genres", dependencies=[Depends(require_origin)])
def set_genres(body: GenreSelection, user_id: CurrentUser, connection: Database) -> GenreSelection:
    genres = accounts.replace_genres(connection, user_id, body.genres)
    if genres is None:
        raise HTTPException(422, detail={"code": "unknown_genre", "message": "Неизвестный жанр"})
    return GenreSelection(genres=genres)


@router.put("/{collection}/{slug}", dependencies=[Depends(require_origin)])
@router.delete("/{collection}/{slug}", dependencies=[Depends(require_origin)])
def set_saved_film(collection: str, slug: str, request: Request, user_id: CurrentUser, connection: Database) -> SavedFilm:
    table = {"favorites": "favorites", "watch-later": "watch_later"}.get(collection)
    if table is None:
        raise HTTPException(404, detail={"code": "not_found", "message": "Список не найден"})
    saved = request.method == "PUT"
    if not accounts.set_saved_film(connection, user_id, table, slug, saved):
        raise HTTPException(404, detail={"code": "movie_not_found", "message": "Фильм не найден"})
    return SavedFilm(saved=saved)
