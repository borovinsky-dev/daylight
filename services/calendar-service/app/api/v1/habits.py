from datetime import date, datetime, timezone
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status

from app.api.dependencies import CurrentUserIdDep, SessionDep
from app.schemas.habit import (
    HabitCreateIn,
    HabitMarkResult,
    HabitOut,
    HabitUpdateIn,
    HistoryOut,
)
from app.services.habit_service import HabitError, HabitService

router = APIRouter(prefix="/habits", tags=["Habits"])


def today_utc() -> date:
    return datetime.now(timezone.utc).date()


def _handle(error: HabitError) -> HTTPException:
    return HTTPException(status_code=error.status_code, detail=str(error))


@router.get("", response_model=list[HabitOut])
async def list_habits(
    session: SessionDep,
    user_id: CurrentUserIdDep,
    day: date | None = Query(default=None, alias="date"),
):
    """Активные привычки на день с отметкой, серией и последней неделей."""
    return await HabitService(session).list_for_day(user_id, day or today_utc())


@router.post("", response_model=HabitOut, status_code=status.HTTP_201_CREATED)
async def create_habit(
    data: HabitCreateIn,
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    service = HabitService(session)
    start = data.start_date or today_utc()

    try:
        habit = await service.create(
            user_id=user_id,
            name=data.name,
            category=data.category,
            start_date=start,
            today_utc=today_utc(),
        )
    except HabitError as error:
        raise _handle(error) from error

    return service.to_out(habit, start)


@router.patch("/{habit_id}", response_model=HabitOut)
async def update_habit(
    habit_id: UUID,
    data: HabitUpdateIn,
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    service = HabitService(session)

    try:
        habit = await service.get_owned(habit_id, user_id)
        habit = await service.update(
            habit,
            today_utc=today_utc(),
            name=data.name,
            category=data.category,
            category_provided="category" in data.model_fields_set,
        )
    except HabitError as error:
        raise _handle(error) from error

    return service.to_out(habit, today_utc())


@router.delete("/{habit_id}", response_model=HabitOut)
async def archive_habit(
    habit_id: UUID,
    session: SessionDep,
    user_id: CurrentUserIdDep,
    day: date | None = Query(default=None, alias="date"),
):
    """Удаление = архивирование с указанного дня (история сохраняется)."""
    service = HabitService(session)
    archive_day = day or today_utc()

    try:
        habit = await service.get_owned(habit_id, user_id)
        habit = await service.archive(habit, archive_day)
    except HabitError as error:
        raise _handle(error) from error

    return service.to_out(habit, archive_day)


@router.put("/{habit_id}/marks/{mark_date}", response_model=HabitMarkResult)
async def put_mark(
    habit_id: UUID,
    mark_date: date,
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """Поставить отметку (идемпотентно): отдаёт привычку и сводку дня."""
    service = HabitService(session)

    try:
        habit = await service.get_owned(habit_id, user_id)
        habit = await service.set_mark(habit, mark_date, today_utc(), marked=True)
    except HabitError as error:
        raise _handle(error) from error

    card, day = await service.mark_result(habit, mark_date)
    return HabitMarkResult(habit=card, day=day)


@router.delete("/{habit_id}/marks/{mark_date}", response_model=HabitMarkResult)
async def delete_mark(
    habit_id: UUID,
    mark_date: date,
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """Снять отметку (идемпотентно): отдаёт привычку и сводку дня."""
    service = HabitService(session)

    try:
        habit = await service.get_owned(habit_id, user_id)
        habit = await service.set_mark(habit, mark_date, today_utc(), marked=False)
    except HabitError as error:
        raise _handle(error) from error

    card, day = await service.mark_result(habit, mark_date)
    return HabitMarkResult(habit=card, day=day)


@router.get("/history", response_model=HistoryOut)
async def get_history(
    session: SessionDep,
    user_id: CurrentUserIdDep,
    from_: date = Query(alias="from"),
    to: date = Query(),
):
    """По каждому дню диапазона: сколько выполнено из активных (не больше 62 дней)."""
    try:
        return await HabitService(session).history(user_id, from_, to)
    except HabitError as error:
        raise _handle(error) from error
