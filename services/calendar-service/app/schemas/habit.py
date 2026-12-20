from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, field_validator

from app.core.categories import HABIT_CATEGORIES


def _clean_name(value: str) -> str:
    cleaned = " ".join(value.split())
    if not 1 <= len(cleaned) <= 60:
        raise ValueError("Name must be 1-60 characters")
    return cleaned


def _check_category(value: str | None) -> str | None:
    if value is not None and value not in HABIT_CATEGORIES:
        raise ValueError(f"Category must be one of: {', '.join(HABIT_CATEGORIES)}")
    return value


# ── Запросы ───────────────────────────────────────────────────────────────


class HabitCreateIn(BaseModel):
    name: str
    category: str | None = None
    # По умолчанию сегодняшний день пользователя; не в будущем
    start_date: date | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _clean_name(value)

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str | None) -> str | None:
        return _check_category(value)


class HabitUpdateIn(BaseModel):
    name: str | None = None
    category: str | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        return None if value is None else _clean_name(value)

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str | None) -> str | None:
        return _check_category(value)


# ── Ответы ────────────────────────────────────────────────────────────────


class HabitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    category: str | None
    done: bool
    streak: int
    # Последние 7 дней по выбранный включительно
    week: list[bool]


class DaySummary(BaseModel):
    date: date
    done: int
    total: int


class HabitMarkResult(BaseModel):
    habit: HabitOut
    day: DaySummary


class HistoryDay(BaseModel):
    date: date
    done: int
    total: int


class HistoryOut(BaseModel):
    days: list[HistoryDay]


# ── Внутренний API для других сервисов ────────────────────────────────────


class CategorySignal(BaseModel):
    category: str
    marks: int
    habits: list[str]


class UserSignalsOut(BaseModel):
    user_id: UUID
    days: int
    categories: list[CategorySignal]
