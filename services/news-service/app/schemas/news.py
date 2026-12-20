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
