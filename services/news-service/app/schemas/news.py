from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Vote = Literal["interesting", "not_interesting"]


class NewsItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    url: str
    source: str
    seen_at: datetime

    # Персонализация: релевантность и причины попадания в подборку
    score: float = 0
    reasons: list[str] = Field(default_factory=list)

    # Голос пользователя по этой статье
    my_vote: Vote | None = None


class FeedbackIn(BaseModel):
    vote: Vote


class FeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    article_url: str
    vote: Vote
    category: str | None = None
    updated_at: datetime


class NewsListOut(BaseModel):
    items: list[NewsItemOut]

    # false, если последнее обращение к GDELT закончилось ошибкой
    source_available: bool

    # false, если identity-service недоступен: лента без интересов
    interests_available: bool = True

    # Когда лента обновлялась успешно в последний раз
    updated_at: datetime | None


# ── Панель персонализации ──────────────────────────────────────────────


class WeightOut(BaseModel):
    """Вес одного источника сигнала: сырая сумма, с затуханием и вклад в очки."""

    name: str
    raw: float
    decayed: float
    applied: float


class HabitSignalOut(BaseModel):
    category: str
    marks: int
    habits: list[str] = Field(default_factory=list)


class VoteEventOut(BaseModel):
    title: str
    source: str
    category: str | None = None
    vote: Vote
    at: datetime | None = None
    # Текущий вес голоса: 1.0 свежий, 0.5 через полураспад
    factor: float


class PersonalizationOut(BaseModel):
    """Что влияет на ленту сейчас: сигналы, веса и история голосов."""

    interests: list[str] = Field(default_factory=list)
    interests_available: bool = True

    habits: list[HabitSignalOut] = Field(default_factory=list)

    sources: list[WeightOut] = Field(default_factory=list)
    categories: list[WeightOut] = Field(default_factory=list)
    events: list[VoteEventOut] = Field(default_factory=list)

    # Текущие константы ранжирования
    weights: dict[str, float] = Field(default_factory=dict)
