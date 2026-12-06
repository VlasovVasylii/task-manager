"""Точка входа: приложение FastAPI, lifespan, инициализация БД, статика."""

from contextlib import asynccontextmanager, closing
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from repository import BASE_DIR, DATABASE_PATH, connect
from router import router as tasks_router


def initialize_database() -> None:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect()) as connection, connection:
        connection.executescript(
            (BASE_DIR / "schema.sql").read_text(encoding="utf-8")
        )


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    yield


app = FastAPI(
    title="Менеджер задач",
    description="REST API для личных задач",
    version="1.0.0",
    lifespan=lifespan,
)

app.include_router(tasks_router)
app.mount("/", StaticFiles(directory=BASE_DIR / "static", html=True), name="static")
