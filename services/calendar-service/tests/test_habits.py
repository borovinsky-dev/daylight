"""Тесты привычек календарного сервиса.

Бизнес-логика проверяется напрямую на in-memory SQLite, внутренний
эндпоинт - через HTTP с подменённой сессией БД.
"""

from datetime import date, timedelta
from uuid import uuid4

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.db.database import get_async_session
from app.main import app
from app.models.habit import Base, Habit
from app.services.habit_service import HabitError, HabitService, compute_streak

TODAY = date(2026, 12, 18)


@pytest.fixture
async def session():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as current:
        yield current
    await engine.dispose()


async def make_habit(session, user_id, name="Run", start=TODAY - timedelta(days=10)):
    service = HabitService(session)
    return await service.create(
        user_id=user_id,
        name=name,
        category="sport",
        start_date=start,
        today_utc=TODAY,
    )


# ── Ответ сразу после создания ────────────────────────────────────────────


async def test_created_habit_can_be_serialized_immediately(session):
    # Регрессия: после commit коллекция marks не загружена, и to_out
    # падал с MissingGreenlet (500 вместо 201).
    service = HabitService(session)
    habit = await make_habit(session, uuid4(), name="Fresh habit")

    card = service.to_out(habit, TODAY)

    assert card.name == "Fresh habit"
    assert card.done is False
    assert card.streak == 0
    assert card.week == [False] * 7


# ── Чужая привычка ───────────────────────────────────────────────────────


async def test_foreign_habit_is_404(session):
    owner = uuid4()
    stranger = uuid4()
    habit = await make_habit(session, owner)

    service = HabitService(session)
    with pytest.raises(HabitError) as error:
        await service.get_owned(habit.id, stranger)

    assert error.value.status_code == 404


# ── Идемпотентность отметок ───────────────────────────────────────────────


async def test_marks_are_idempotent(session):
    user = uuid4()
    habit = await make_habit(session, user)
    service = HabitService(session)
    day = TODAY - timedelta(days=1)

    await service.set_mark(habit, day, TODAY, marked=True)
    await service.set_mark(habit, day, TODAY, marked=True)

    refreshed = await service.get_owned(habit.id, user)
    assert sum(1 for mark in refreshed.marks if mark.mark_date == day) == 1

    await service.set_mark(refreshed, day, TODAY, marked=False)
    await service.set_mark(refreshed, day, TODAY, marked=False)

    refreshed = await service.get_owned(habit.id, user)
    assert all(mark.mark_date != day for mark in refreshed.marks)


# ── Будущий день и день до start_date ────────────────────────────────────


async def test_future_day_is_rejected(session):
    habit = await make_habit(session, uuid4())
    service = HabitService(session)

    # (UTC + 1 день) - это ещё допустимая «сегодня» у пользователя
    with pytest.raises(HabitError):
        await service.set_mark(habit, TODAY + timedelta(days=2), TODAY, marked=True)

    # Сегодня и завтра можно (завтра может быть сегодня у пользователя)
    await service.set_mark(habit, TODAY, TODAY, marked=True)


async def test_day_before_start_is_rejected(session):
    user = uuid4()
    habit = await make_habit(session, user, start=TODAY - timedelta(days=2))
    service = HabitService(session)

    with pytest.raises(HabitError):
        await service.set_mark(habit, TODAY - timedelta(days=3), TODAY, marked=True)

    await service.set_mark(habit, TODAY - timedelta(days=2), TODAY, marked=True)


# ── Лимит и дубль названия ───────────────────────────────────────────────


async def test_active_limit_is_20(session):
    user = uuid4()
    for index in range(20):
        await make_habit(session, user, name=f"Habit {index}")

    service = HabitService(session)
    with pytest.raises(HabitError):
        await service.create(user, "One more", None, TODAY, TODAY)


async def test_duplicate_name_case_insensitive(session):
    user = uuid4()
    await make_habit(session, user, name="Read 20 pages")

    service = HabitService(session)
    with pytest.raises(HabitError):
        await service.create(user, "  read 20 PAGES ", None, TODAY, TODAY)


# ── Архивирование и история прошлых дней ────────────────────────────────


async def test_archive_keeps_history(session):
    user = uuid4()
    habit = await make_habit(session, user, start=TODAY - timedelta(days=10))
    service = HabitService(session)

    yesterday = TODAY - timedelta(days=1)
    await service.set_mark(habit, yesterday, TODAY, marked=True)

    # Архив с сегодня: вчерашний день сохраняется
    await service.archive(habit, TODAY)

    history = await service.history(user, TODAY - timedelta(days=2), TODAY)
    by_day = {entry.date: entry for entry in history.days}

    assert by_day[yesterday].total == 1
    assert by_day[yesterday].done == 1
    assert by_day[TODAY].total == 0

    # Отметиться на прошлый день всё ещё можно, на сегодня - нет
    habit = await service.get_owned(habit.id, user)
    await service.set_mark(habit, yesterday, TODAY, marked=False)
    with pytest.raises(HabitError):
        await service.set_mark(habit, TODAY, TODAY, marked=True)


# ── Серия ────────────────────────────────────────────────────────────────


def test_streak_counts_back_from_day():
    marks = {date(2026, 12, 16), date(2026, 12, 15), date(2026, 12, 14)}

    # Текущий день не отмечен: серия считается с предыдущего
    assert compute_streak(marks, date(2026, 12, 17)) == 3
    # Текущий день отмечен
    marks.add(date(2026, 12, 17))
    assert compute_streak(marks, date(2026, 12, 17)) == 4
    # Разрыв в серии
    assert compute_streak({date(2026, 12, 17)}, date(2026, 12, 17)) == 1
    assert compute_streak(set(), date(2026, 12, 17)) == 0


# ── Границы диапазона истории ────────────────────────────────────────────


async def test_history_range_bounds(session):
    user = uuid4()
    service = HabitService(session)

    # 62 дня включительно
    start = date(2026, 10, 1)
    end = start + timedelta(days=61)
    result = await service.history(user, start, end)
    assert len(result.days) == 62

    with pytest.raises(HabitError):
        await service.history(user, start, end + timedelta(days=1))

    with pytest.raises(HabitError):
        await service.history(user, end, start)


# ── Внутренний эндпоинт ─────────────────────────────────────────────────


@pytest.fixture
async def http_client(session):
    import httpx

    async def override():
        yield session

    app.dependency_overrides[get_async_session] = override
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as current:
        yield current
    app.dependency_overrides.clear()


async def test_internal_signals_requires_token(http_client):
    user = uuid4()

    assert (await http_client.get(f"/internal/users/{user}/signals")).status_code == 403
    assert (
        await http_client.get(
            f"/internal/users/{user}/signals",
            headers={"X-Internal-Token": "wrong"},
        )
    ).status_code == 403


async def test_internal_signals_counts(http_client, session):
    user = uuid4()

    habit = Habit(
        user_id=user,
        name="Running",
        category="sport",
        start_date=date.today() - timedelta(days=10),
    )
    session.add(habit)
    await session.commit()
    await session.refresh(habit)

    from app.models.habit import HabitMark

    for offset in range(3):
        session.add(
            HabitMark(habit_id=habit.id, mark_date=date.today() - timedelta(days=offset))
        )
    # Привычка без категории в сводку не попадает
    session.add(
        Habit(
            user_id=user,
            name="No category",
            start_date=date.today() - timedelta(days=1),
        )
    )
    await session.commit()

    response = await http_client.get(
        f"/internal/users/{user}/signals?days=7",
        headers={"X-Internal-Token": settings.internal_token},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["user_id"] == str(user)
    assert payload["days"] == 7
    assert payload["categories"] == [
        {"category": "sport", "marks": 3, "habits": ["Running"]}
    ]
