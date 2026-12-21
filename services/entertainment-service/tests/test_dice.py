"""Тесты кубика entertainment-сервиса.

Правила (сутки, лимит, счётчики) проверяются на in-memory SQLite,
внутренние эндпоинты - через HTTP с подменённой сессией БД.
"""

from datetime import date, datetime, timedelta, timezone
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.dice import DAILY_ROLLS, FACES, local_today, resolve_timezone, sort_faces
from app.db.database import get_async_session
from app.main import app
from app.models.dice import DiceDay, DiceRoll
from app.models.base import Base
from app.services import dice_service
from app.services.dice_service import DiceService

NOW = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)


@pytest.fixture
async def session():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        # Только таблицы кубика: остальные модели используют типы PostgreSQL
        # (например, ARRAY у tarot_cards), которые SQLite не умеет.
        await connection.run_sync(
            lambda sync: Base.metadata.create_all(
                sync, tables=[DiceDay.__table__, DiceRoll.__table__]
            )
        )
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as current:
        yield current
    await engine.dispose()


@pytest.fixture
async def client(session):
    async def override():
        yield session

    app.dependency_overrides[get_async_session] = override
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as http:
        yield http
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def fixed_roll(monkeypatch):
    """Детерминированная грань: в тестах не зависит от случайности."""
    monkeypatch.setattr(dice_service, "roll_value", lambda: 1)


# --- Правила суток ---------------------------------------------------------


def test_local_today_uses_timezone():
    # 23:30 UTC 21 декабря - в Токио уже 22 декабря
    tokyo = timezone(timedelta(hours=9))
    assert local_today(tokyo, NOW.replace(hour=23, minute=30)) == date(2026, 12, 22)
    assert local_today(timezone.utc, NOW.replace(hour=23, minute=30)) == date(2026, 12, 21)


def test_resolve_timezone_falls_back_to_utc():
    assert resolve_timezone(None) is timezone.utc
    assert resolve_timezone("Not/AZone") is timezone.utc


def test_sort_faces_rarest_first():
    order = [face.value for face in sort_faces({1, 4, 6})]
    assert order == [6, 4, 1]


def test_all_faces_have_weights():
    assert sum(FACES[value].weight for value in FACES) == 100
    for value in range(1, 7):
        assert FACES[value].value == value
        assert FACES[value].emoji


# --- Лимит и счётчики ------------------------------------------------------


async def test_limit_is_enforced(session):
    service = DiceService(session)
    user_id = uuid4()
    zone = timezone.utc

    for _ in range(DAILY_ROLLS):
        assert await service.roll(user_id, zone, NOW) is not None

    assert await service.roll(user_id, zone, NOW) is None

    state = await service.state(user_id, zone, NOW)
    assert state.used == DAILY_ROLLS
    assert state.remaining == 0


async def test_rolls_are_isolated_per_user_and_day(session):
    service = DiceService(session)
    zone = timezone.utc
    first, second = uuid4(), uuid4()

    await service.roll(first, zone, NOW)
    await service.roll(first, zone, NOW)
    await service.roll(second, zone, NOW)

    assert (await service.state(first, zone, NOW)).used == 2
    assert (await service.state(second, zone, NOW)).used == 1

    # Следующие сутки начинаются с нуля
    tomorrow = NOW + timedelta(days=1)
    assert (await service.state(first, zone, tomorrow)).used == 0


async def test_counts_group_rolls(session):
    service = DiceService(session)
    user_id = uuid4()
    zone = timezone.utc

    for _ in range(3):
        await service.roll(user_id, zone, NOW)

    state = await service.state(user_id, zone, NOW)
    assert state.counts == {1: 3}
    assert state.last_roll is not None
    assert state.last_roll.value == 1


# --- HTTP-эндпоинты -------------------------------------------------------


async def test_today_endpoint(client):
    response = await client.get("/api/dice/today", headers={"X-User-Id": str(uuid4())})
    assert response.status_code == 200

    body = response.json()
    assert body["limit"] == DAILY_ROLLS
    assert body["used"] == 0
    assert body["remaining"] == DAILY_ROLLS
    assert body["drops"] == []
    assert body["last_roll"] is None


async def test_roll_endpoint_returns_state(client):
    headers = {"X-User-Id": str(uuid4())}
    response = await client.post("/api/dice/roll", headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert body["roll"]["value"] == 1
    assert body["used"] == 1
    assert body["drops"] == [{"value": 1, "emoji": "🌱", "rarity": "Common", "count": 1}]


async def test_roll_endpoint_429(client, session):
    user_id = uuid4()
    headers = {"X-User-Id": str(user_id)}
    # Без X-Timezone сервер считает сутки по UTC.
    session.add(DiceDay(user_id=user_id, local_date=local_today(timezone.utc), used=DAILY_ROLLS))
    await session.commit()

    response = await client.post("/api/dice/roll", headers=headers)
    assert response.status_code == 429
    assert response.json()["detail"] == "No rolls left today"
    assert response.json()["resets_at"]


async def test_requires_user_header(client):
    response = await client.get("/api/dice/today")
    assert response.status_code == 401
