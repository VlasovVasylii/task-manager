from contextlib import asynccontextmanager, closing
from datetime import date
import os
from pathlib import Path
import sqlite3
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator


BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = Path(os.getenv("DATABASE_PATH", BASE_DIR / "tasks.db"))
if not DATABASE_PATH.is_absolute():
    DATABASE_PATH = BASE_DIR / DATABASE_PATH

Status = Literal["Новая", "В работе", "Выполнена"]
Priority = Literal["Низкий", "Средний", "Высокий"]


def connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.create_function(
        "py_lower",
        1,
        lambda v: v.lower() if v is not None else None,
        deterministic=True,
    )
    return connection


def initialize_database() -> None:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect()) as connection, connection:
        connection.executescript((BASE_DIR / "schema.sql").read_text(encoding="utf-8"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    yield


app = FastAPI(title="Менеджер задач", description="REST API для личных задач", version="1.0.0", lifespan=lifespan)


class TaskInput(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=5000)
    due_date: date
    priority: Priority
    status: Status = "Новая"

    @field_validator("title")
    @classmethod
    def title_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Название обязательно и не может состоять только из пробелов")
        return value


def task_by_id(task_id: int) -> dict:
    with closing(connect()) as connection, connection:
        row = connection.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    return dict(row)


@app.get("/api/tasks", summary="Получить список задач")
def list_tasks(
    status: Status | None = Query(default=None),
    priority: Priority | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
) -> list[dict]:
    conditions, values = [], []
    if status:
        conditions.append("status = ?")
        values.append(status)
    if priority:
        conditions.append("priority = ?")
        values.append(priority)
    if search and search.strip():
        conditions.append("py_lower(title) LIKE ? ESCAPE '\\'")
        escaped = search.strip().lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        values.append(f"%{escaped}%")
    where = f" WHERE {' AND '.join(conditions)}" if conditions else ""
    with closing(connect()) as connection, connection:
        rows = connection.execute(f"SELECT * FROM tasks{where} ORDER BY created_at DESC, id DESC", values).fetchall()
    return [dict(row) for row in rows]


@app.get("/api/tasks/{task_id}", summary="Получить задачу")
def get_task(task_id: int) -> dict:
    return task_by_id(task_id)


@app.post("/api/tasks", status_code=201, summary="Создать задачу")
def create_task(task: TaskInput) -> dict:
    with closing(connect()) as connection, connection:
        cursor = connection.execute(
            "INSERT INTO tasks (title, description, due_date, priority, status) VALUES (?, ?, ?, ?, ?)",
            (task.title, task.description, task.due_date.isoformat(), task.priority, task.status),
        )
        task_id = cursor.lastrowid
    return task_by_id(task_id)


@app.put("/api/tasks/{task_id}", summary="Обновить задачу")
def update_task(task_id: int, task: TaskInput) -> dict:
    with closing(connect()) as connection, connection:
        cursor = connection.execute(
            "UPDATE tasks SET title = ?, description = ?, due_date = ?, priority = ?, status = ? WHERE id = ?",
            (task.title, task.description, task.due_date.isoformat(), task.priority, task.status, task_id),
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Задача не найдена")
    return task_by_id(task_id)


@app.delete("/api/tasks/{task_id}", status_code=204, summary="Удалить задачу")
def delete_task(task_id: int) -> Response:
    with closing(connect()) as connection, connection:
        cursor = connection.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Задача не найдена")
    return Response(status_code=204)


app.mount("/", StaticFiles(directory=BASE_DIR / "static", html=True), name="static")

