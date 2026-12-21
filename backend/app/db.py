from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from psycopg import Connection
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool

from .config import database_conninfo


def create_pool() -> ConnectionPool:
    return ConnectionPool(
        conninfo=database_conninfo(),
        kwargs={"row_factory": dict_row},
        min_size=1,
        max_size=5,
        timeout=3,
        check=ConnectionPool.check_connection,
        open=False,
    )


def get_connection(request: Request) -> Iterator[Connection[DictRow]]:
    with request.app.state.pool.connection() as connection:
        yield connection


Database = Annotated[Connection[DictRow], Depends(get_connection, scope="function")]
