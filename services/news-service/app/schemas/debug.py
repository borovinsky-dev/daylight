from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class SimulationIn(BaseModel):
    """Вход симулятора: какие сигналы отключить (True = off) и возраст голосов."""

    toggles: Dict[str, bool] = Field(
        default_factory=dict,
        description="Ключи: interests, habits, votes, source, topic",
    )
    age_days: int = Field(0, ge=0, le=180)


# Вклады с расшифровкой
class SignalContributionOut(BaseModel):
    amount: float = Field(..., description="Число баллов")
    reason: str = Field(..., description="Почему начислено")
    matched: List[str] = Field(default_factory=list, description="Совпавшие интересы/категории")
    coefficient: float = Field(..., description="Применённый коэффициент веса")
    source: Optional[str] = Field(default=None, description="Источник или тема, к которой относится вклад")
    kind: Optional[str] = Field(default=None, description="interest | habit | article_vote | source | topic")


# Пересчитанная статья с полной диагностикой
class RankedArticleDebugOut(BaseModel):
    id: int
    title: str
    url: str
    source: str
    seen_at: datetime
    score: float
    position: int
    contributions: List[SignalContributionOut] = Field(..., description="Разбивка по сигналам")
    reasons: List[str] = Field(default_factory=list)


# Пользовательские сигналы
class SignalsDebugOut(BaseModel):
    interests: List[str] = Field(default_factory=list)
    interest_matches: List[Dict[str, Any]] = Field(default_factory=list, description="Совпадения интересов с новостями: interest, article_ids")
    habits: List[Dict[str, Any]] = Field(default_factory=list, description="Привычки: category, marks, max_marks, weight, mapping")
    feedback: Dict[str, Any] = Field(default_factory=dict, description="Обратная связь: like_count, dislike_count, source_prefs, topic_prefs, events")
    events: List[Dict[str, Any]] = Field(default_factory=list, description="Голоса: article_url, vote, factor, age_days")


# Затухание голосов
class DecayDebugOut(BaseModel):
    article_url: str
    vote: Literal["interesting", "not_interesting"]
    age_days: float
    factor: float
    current_contribution: float
    original_contribution: float


# Симуляция (временная пересчётка)
class SimulationOut(BaseModel):
    user_id: str
    toggles: Dict[str, bool]
    articles: List[RankedArticleDebugOut]
    explanation: str
