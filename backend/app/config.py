from os import environ
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from psycopg.conninfo import make_conninfo


def public_origin() -> str:
    origin = environ.get("CINEMATCH_ORIGIN", "http://127.0.0.1:8000").rstrip("/")
    parsed = urlsplit(origin)
    if (parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username is not None
            or parsed.path or parsed.query or parsed.fragment):
        raise RuntimeError("CINEMATCH_ORIGIN must be an HTTP(S) origin without a path")
    return origin


def database_conninfo() -> str:
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    database_url = environ.get("DATABASE_URL")
    if database_url:
        if urlsplit(database_url).scheme not in {"postgres", "postgresql"}:
            raise RuntimeError("DATABASE_URL must be a PostgreSQL URL")
        return make_conninfo(database_url, sslmode="require", connect_timeout=3)

    required = ("POSTGRES_DB", "POSTGRES_USER", "POSTGRES_PASSWORD")
    missing = [name for name in required if not environ.get(name)]
    if missing:
        raise RuntimeError(f"Missing database settings: {', '.join(missing)}")

    return make_conninfo(
        host=environ.get("POSTGRES_HOST") or "127.0.0.1",
        port=environ.get("POSTGRES_PORT") or "5432",
        dbname=environ["POSTGRES_DB"],
        user=environ["POSTGRES_USER"],
        password=environ["POSTGRES_PASSWORD"],
        connect_timeout=3,
    )
