from fastapi import APIRouter, Depends, HTTPException, Request, Response

from ..db import Database
from ..repositories.accounts import get_account
from ..schemas import Account, Login, Registration
from ..security import COOKIE_NAME, COOKIE_PATH, issue_session, password_hasher
from ..security import require_origin, revoke_session, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"], dependencies=[Depends(require_origin)])


@router.post("/register", status_code=201)
def register(body: Registration, request: Request, response: Response, connection: Database) -> Account:
    password_hash = password_hasher.hash(body.password.get_secret_value())
    row = connection.execute("""
        INSERT INTO public.users (name, email, password_hash) VALUES (%s, %s, %s)
        ON CONFLICT (email) DO NOTHING RETURNING id
    """, (body.name, body.email, password_hash)).fetchone()
    if row is None:
        raise HTTPException(409, detail={"code": "email_taken", "message": "Адрес уже зарегистрирован"})
    issue_session(connection, request, response, row["id"])
    return Account.model_validate(get_account(connection, row["id"]))


@router.post("/login")
def login(body: Login, request: Request, response: Response, connection: Database) -> Account:
    row = connection.execute(
        "SELECT id, password_hash FROM public.users WHERE email = %s", (body.email,),
    ).fetchone()
    stored_hash = row["password_hash"] if row is not None else None
    if not verify_password(body.password.get_secret_value(), stored_hash):
        raise HTTPException(401, detail={"code": "invalid_credentials", "message": "Неверная почта или пароль"})
    issue_session(connection, request, response, row["id"])
    return Account.model_validate(get_account(connection, row["id"]))


@router.post("/logout", status_code=204)
def logout(request: Request, connection: Database) -> Response:
    revoke_session(connection, request)
    response = Response(status_code=204)
    response.delete_cookie(
        COOKIE_NAME, path=COOKIE_PATH, httponly=True, samesite="lax",
        secure=request.app.state.public_origin.startswith("https://"),
    )
    return response
