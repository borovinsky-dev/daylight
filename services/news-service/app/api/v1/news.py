from typing import Dict

from fastapi import APIRouter, HTTPException, Query, status

from app.api.dependencies import CurrentUserIdDep, SessionDep
from app.core.config import settings
from app.schemas.debug import SimulationIn
from app.schemas.news import (
    FeedbackIn,
    FeedbackOut,
    HabitSignalOut,
    NewsListOut,
    PersonalizationOut,
    VoteEventOut,
    WeightOut,
)
from app.services.news_service import NewsArticleNotFound, NewsService

router = APIRouter(prefix="/news", tags=["News"])

DEFAULT_LIMIT = 20
MAX_LIMIT = 50


@router.get("", response_model=NewsListOut)
async def get_news(
    session: SessionDep,
    user_id: CurrentUserIdDep,
    limit: int = Query(DEFAULT_LIMIT, ge=1, le=MAX_LIMIT),
):
    """Персональная лента: интересы профиля и привычки, из кэша GDELT.

    Клиент не диктует персонализацию: интересы news-service читает сам
    из identity-service, сигналы привычек - из calendar-service.
    """
    return await NewsService(session).get_news(limit, user_id=str(user_id))


@router.get("/personalization", response_model=PersonalizationOut)
async def get_personalization(
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """Что влияет на ленту: интересы, привычки, веса голосов и их история.

    Голоса затухают по возрасту (полураспад - VOTE_HALF_LIFE_DAYS),
    поэтому raw и decayed показаны рядом.
    """
    snapshot, interests_available, weights = await NewsService(session).personalization(
        user_id=str(user_id)
    )

    return PersonalizationOut(
        interests=snapshot.interests,
        interests_available=interests_available,
        habits=[
            HabitSignalOut(category=signal.category, marks=signal.marks, habits=signal.habits)
            for signal in snapshot.signals
        ],
        sources=[WeightOut(**vars(row)) for row in snapshot.sources],
        categories=[WeightOut(**vars(row)) for row in snapshot.categories],
        events=[
            VoteEventOut(
                title=event.title,
                source=event.source,
                category=event.category,
                vote=event.vote,
                at=event.at,
                factor=round(event.factor, 3),
            )
            for event in snapshot.events
        ],
        weights=weights,
    )


@router.put("/{article_id}/feedback", response_model=FeedbackOut)
async def put_feedback(
    article_id: int,
    data: FeedbackIn,
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """Поставить или сменить голос по статье (идемпотентно)."""
    try:
        feedback = await NewsService(session).set_vote(
            article_id,
            user_id=str(user_id),
            vote=data.vote,
        )
    except NewsArticleNotFound as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return feedback


@router.delete("/{article_id}/feedback", status_code=status.HTTP_204_NO_CONTENT)
async def delete_feedback(
    article_id: int,
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """Отменить голос (идемпотентно)."""
    try:
        await NewsService(session).remove_vote(article_id, user_id=str(user_id))
    except NewsArticleNotFound as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc


# ── Personalization Lab: диагностика ───────────────────────────────────────
# Доступны только при DEBUG=true (защита от использования в проде).
# Отдают 404 в остальных конфигурациях, чтобы не exposing internals.
# Добавлены под префиксом /news/debug — нужны явные прокси в api-gateway
# (общий маска /{path:path} работает без префикса /news и их не покроет).

@router.get("/debug/ranking")
async def debug_ranking(
    session: SessionDep,
    user_id: CurrentUserIdDep,
    limit: int = Query(DEFAULT_LIMIT, ge=1, le=MAX_LIMIT),
):
    """Подробный рейтинг новостей для отладки персонализации."""
    if not settings.debug:
        raise HTTPException(status_code=404, detail="Debug endpoint disabled")
    return await NewsService(session).debug_ranking(user_id=str(user_id), limit=limit)


@router.get("/debug/signals")
async def debug_signals(
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """Пользовательские сигналы: интересы, привычки, обратная связь."""
    if not settings.debug:
        raise HTTPException(status_code=404, detail="Debug endpoint disabled")
    return await NewsService(session).debug_signals(user_id=str(user_id))


@router.get("/debug/decay")
async def debug_decay(
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """История голосов и их затухание."""
    if not settings.debug:
        raise HTTPException(status_code=404, detail="Debug endpoint disabled")
    return await NewsService(session).debug_decay(user_id=str(user_id))


@router.post("/debug/simulate")
async def debug_simulate(
    session: SessionDep,
    user_id: CurrentUserIdDep,
    payload: SimulationIn,
):
    """Временная пересчётка: как изменение предпочтений влияет на рейтинг."""
    if not settings.debug:
        raise HTTPException(status_code=404, detail="Debug endpoint disabled")
    return await NewsService(session).simulate_personalization(
        user_id=str(user_id),
        toggles=payload.toggles,
        age_days=payload.age_days,
    )
