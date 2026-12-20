from uuid import UUID

from fastapi import APIRouter, Query

from app.api.dependencies import InternalAuthDep, SessionDep
from app.schemas.habit import UserSignalsOut
from app.services.habit_service import MAX_SIGNAL_DAYS, HabitService

router = APIRouter(prefix="/internal", tags=["Internal"])


@router.get("/users/{user_id}/signals", response_model=UserSignalsOut)
async def user_signals(
    user_id: UUID,
    session: SessionDep,
    _auth: InternalAuthDep,
    days: int = Query(7, ge=1, le=MAX_SIGNAL_DAYS),
):
    """Сводка по категориям привычек за период (для news-service).

    Доступна только между сервисами: X-Internal-Token, шлюз сюда не проксирует.
    """
    return await HabitService(session).user_signals(user_id, days)
