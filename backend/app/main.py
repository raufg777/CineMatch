from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg import OperationalError
from psycopg_pool import PoolTimeout
from starlette.exceptions import HTTPException

from .api.auth import router as auth_router
from .api.catalog import router as catalog_router
from .api.me import router as me_router
from .config import public_origin
from .db import create_pool


@asynccontextmanager
async def lifespan(app: FastAPI):
    with create_pool() as pool:
        app.state.pool = pool
        app.state.public_origin = public_origin()
        yield


app = FastAPI(title="CineMatch API", lifespan=lifespan)
app.include_router(catalog_router)
app.include_router(auth_router)
app.include_router(me_router)


@app.middleware("http")
async def no_cache_for_private_api(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path == "/api/me" or path.startswith(("/api/me/", "/api/auth/")):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, dict) else {
        "code": "http_error", "message": str(exc.detail),
    }
    return JSONResponse({"error": detail}, status_code=exc.status_code, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse({"error": {"code": "validation_error", "message": exc.errors()[0]["msg"]}}, 422)


@app.exception_handler(PoolTimeout)
@app.exception_handler(OperationalError)
async def database_error(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse({"error": {"code": "database_unavailable", "message": "База данных недоступна"}}, 503)


@app.get("/health", tags=["status"])
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/ready", tags=["status"], responses={503: {"description": "Database or schema unavailable"}})
def ready(request: Request, response: Response) -> dict[str, str]:
    try:
        with request.app.state.pool.connection() as connection:
            result = connection.execute("""
                SELECT to_regclass('public.movies') IS NOT NULL
                   AND to_regclass('public.countries') IS NOT NULL
                   AND to_regclass('public.genres') IS NOT NULL
                   AND to_regclass('public.movie_genres') IS NOT NULL
                   AND to_regclass('public.users') IS NOT NULL
                   AND to_regclass('public.auth_sessions') IS NOT NULL
                   AND to_regclass('public.favorites') IS NOT NULL
                   AND to_regclass('public.watch_later') IS NOT NULL
                   AND to_regclass('public.user_genres') IS NOT NULL
                   AND to_regclass('public.ratings') IS NOT NULL
                   AND to_regclass('public.watch_links') IS NOT NULL AS ready
            """).fetchone()
            if result["ready"]:
                return {"status": "ready"}
    except (OperationalError, PoolTimeout):
        pass
    response.status_code = 503
    return {"status": "not_ready"}
