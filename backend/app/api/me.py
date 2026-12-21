from fastapi import APIRouter, Depends, HTTPException, Request

from ..db import Database
from ..repositories import accounts
from ..repositories.ratings import save_rating
from ..schemas import Account, GenreSelection, RatingInput, SavedFilm, SavedRating
from ..security import CurrentUser, require_origin, unauthorized

router = APIRouter(prefix="/api/me", tags=["account"])


@router.get("")
def me(user_id: CurrentUser, connection: Database) -> Account:
    account = accounts.get_account(connection, user_id)
    if account is None:
        raise unauthorized()
    return Account.model_validate(account)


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
