"""HTTP-слой: Pydantic-модели и маршруты задач."""

from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field, field_validator

from repository import TaskRepository

Status = Literal["Новая", "В работе", "Выполнена"]
Priority = Literal["Низкий", "Средний", "Высокий"]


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


router = APIRouter(prefix="/api/tasks", tags=["tasks"])
repo = TaskRepository()


@router.get("", summary="Получить список задач")
def list_tasks(
    status: Status | None = Query(default=None),
    priority: Priority | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
) -> list[dict]:
    return repo.get_all(status=status, priority=priority, search=search)


@router.get("/{task_id}", summary="Получить задачу")
def get_task(task_id: int) -> dict:
    task = repo.get_by_id(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    return task


@router.post("", status_code=201, summary="Создать задачу")
def create_task(task: TaskInput) -> dict:
    return repo.create(
        title=task.title,
        description=task.description,
        due_date=task.due_date.isoformat(),
        priority=task.priority,
        status=task.status,
    )


@router.put("/{task_id}", summary="Обновить задачу")
def update_task(task_id: int, task: TaskInput) -> dict:
    updated = repo.update(
        task_id,
        title=task.title,
        description=task.description,
        due_date=task.due_date.isoformat(),
        priority=task.priority,
        status=task.status,
    )
    if updated is None:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    return updated


@router.delete("/{task_id}", status_code=204, summary="Удалить задачу")
def delete_task(task_id: int) -> Response:
    if not repo.delete(task_id):
        raise HTTPException(status_code=404, detail="Задача не найдена")
    return Response(status_code=204)
