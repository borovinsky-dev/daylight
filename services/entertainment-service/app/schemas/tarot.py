from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


# ── Карты ─────────────────────────────────────────────────────────────────


class TarotCardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    arcana: str
    suit: str | None
    meaning: str
    tags: list[str]
    image_id: str


# ── Карты внутри расклада ──────────────────────────────────────────────────


class ReadingCardOut(BaseModel):
    """Карта расклада: закрытая карта не раскрывает себя."""

    position: int
    is_revealed: bool
    revealed_at: datetime | None

    # Заполняются только после открытия: до этого положение карты тоже скрыто
    is_reversed: bool | None = None
    card: TarotCardOut | None = None
    interpretation: str | None = None


# ── Расклад ───────────────────────────────────────────────────────────────


class ReadingOut(BaseModel):
    id: UUID
    week_start: date
    created_at: datetime
    cards: list[ReadingCardOut]

    # Общий вывод: появляется, когда открыты все три карты
    analysis: str | None = None


class RevealIn(BaseModel):
    # Позиция карты, которую открываем: 0, 1 или 2
    position: int = Field(ge=0, le=2)
