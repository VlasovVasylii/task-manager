"""Слой доступа к данным: соединение с SQLite и репозиторий задач."""

from contextlib import closing
import os
from pathlib import Path
import sqlite3

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = Path(os.getenv("DATABASE_PATH", BASE_DIR / "tasks.db"))
if not DATABASE_PATH.is_absolute():
    DATABASE_PATH = BASE_DIR / DATABASE_PATH


def connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.create_function(
        "py_lower", 1,
        lambda v: v.lower() if v is not None else None,
        deterministic=True,
    )
    return connection


class TaskRepository:
    """CRUD для задач. Возвращает dict | None, не знает про HTTP."""

    def get_all(
        self,
        status: str | None = None,
        priority: str | None = None,
        search: str | None = None,
    ) -> list[dict]:
        search_param: str | None = None
        if search and search.strip():
            escaped = (
                search.strip().lower()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_")
            )
            search_param = f"%{escaped}%"

        sql = """
            SELECT *
            FROM tasks
            WHERE (:status   IS NULL OR status      = :status)
              AND (:priority IS NULL OR priority    = :priority)
              AND (:search   IS NULL OR py_lower(title) LIKE :search ESCAPE '\\')
            ORDER BY created_at DESC, id DESC
        """

        params = {
            "status": status or None,
            "priority": priority or None,
            "search": search_param,
        }
        with closing(connect()) as connection:
            rows = connection.execute(sql, params).fetchall()
        return [dict(row) for row in rows]

    def get_by_id(self, task_id: int) -> dict | None:
        with closing(connect()) as connection:
            row = connection.execute(
                "SELECT * FROM tasks WHERE id = ?", (task_id,)
            ).fetchone()
        return dict(row) if row else None

    def create(
        self, *,
        title: str, description: str, due_date: str,
        priority: str, status: str,
    ) -> dict:
        with closing(connect()) as connection, connection:
            row = connection.execute(
                "INSERT INTO tasks (title, description, due_date, priority, status) "
                "VALUES (?, ?, ?, ?, ?) RETURNING *",
                (title, description, due_date, priority, status),
            ).fetchone()
        return dict(row)

    def update(
        self, task_id: int, *,
        title: str, description: str, due_date: str,
        priority: str, status: str,
    ) -> dict | None:
        with closing(connect()) as connection, connection:
            row = connection.execute(
                "UPDATE tasks SET title = ?, description = ?, due_date = ?, "
                "priority = ?, status = ? WHERE id = ? RETURNING *",
                (title, description, due_date, priority, status, task_id),
            ).fetchone()
        return dict(row) if row else None

    def delete(self, task_id: int) -> bool:
        with closing(connect()) as connection, connection:
            cursor = connection.execute(
                "DELETE FROM tasks WHERE id = ?", (task_id,)
            )
            return cursor.rowcount > 0
