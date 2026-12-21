from hashlib import sha256
from secrets import token_urlsafe
from typing import Annotated
from uuid import UUID

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from argon2.low_level import Type
from fastapi import Depends, HTTPException, Request, Response
from psycopg import Connection
from psycopg.rows import DictRow

from .db import Database

COOKIE_NAME = "cinematch_session"
COOKIE_PATH = "/api"
SESSION_SECONDS = 7 * 24 * 60 * 60
SEED_NO_LOGIN = "!cinematch-seed-no-login"
password_hasher = PasswordHasher(type=Type.ID)
_DUMMY_HASH = password_hasher.hash(token_urlsafe(32))


def verify_password(password: str, stored_hash: str | None) -> bool:
    usable = stored_hash is not None and stored_hash != SEED_NO_LOGIN
    try:
        verified = password_hasher.verify(stored_hash if usable else _DUMMY_HASH, password)
    except (InvalidHashError, VerificationError):
        return False
    return usable and verified


def require_origin(request: Request) -> None:
    if request.headers.getlist("origin") != [request.app.state.public_origin]:
        raise HTTPException(403, detail={"code": "invalid_origin", "message": "Недопустимый Origin"})


def _token_hash(token: str) -> bytes:
    return sha256(token.encode("utf-8")).digest()


def revoke_session(connection: Connection[DictRow], request: Request) -> None:
    token = request.cookies.get(COOKIE_NAME)
    if token:
        connection.execute("DELETE FROM public.auth_sessions WHERE token_hash = %s", (_token_hash(token),))


def issue_session(connection: Connection[DictRow], request: Request, response: Response, user_id: UUID) -> None:
    revoke_session(connection, request)
    token = token_urlsafe(32)
    connection.execute("""
        INSERT INTO public.auth_sessions (user_id, token_hash, expires_at)
        VALUES (%s, %s, now() + %s * interval '1 second')
    """, (user_id, _token_hash(token), SESSION_SECONDS))
    response.set_cookie(
        COOKIE_NAME, token, max_age=SESSION_SECONDS, path=COOKIE_PATH,
        httponly=True, samesite="lax", secure=request.app.state.public_origin.startswith("https://"),
    )


def unauthorized() -> HTTPException:
    return HTTPException(401, detail={"code": "authentication_required", "message": "Войдите в аккаунт"})


def current_user(request: Request, connection: Database) -> UUID:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise unauthorized()
    row = connection.execute("""
        SELECT user_id FROM public.auth_sessions
        WHERE token_hash = %s AND expires_at > now()
    """, (_token_hash(token),)).fetchone()
    if row is None:
        raise unauthorized()
    return row["user_id"]


CurrentUser = Annotated[UUID, Depends(current_user)]
