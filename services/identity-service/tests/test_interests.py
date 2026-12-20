"""Тесты интересов и внутреннего эндпоинта identity-service.

Валидация проверяется напрямую, HTTP-эндпоинты - через ASGI-транспорт
httpx с подменённой сессией БД на in-memory SQLite.
"""

from uuid import uuid4

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.api.dependencies import get_current_user_id
from app.core.config import settings
from app.core.interests import MAX_INTERESTS, INTERESTS, validate_interests
from app.db.db_connection import get_async_session
from app.main import app
from app.models.base import Base
from app.models.user import User

# ── Валидация ────────────────────────────────────────────────────────────

def test_valid_interests_are_kept_in_order():
    assert validate_interests(["Sport", "technology"]) == ["sport", "technology"]

def test_empty_list_is_allowed():
    assert validate_interests([]) == []

def test_unknown_interest_is_rejected():
    with pytest.raises(ValueError, match="Unknown interest"):
        validate_interests(["astrology"])

def test_duplicates_are_rejected():
    with pytest.raises(ValueError, match="Duplicate interest"):
        validate_interests(["sport", "sport"])

def test_too_many_interests_are_rejected():
    with pytest.raises(ValueError, match="At most"):
        validate_interests(list(INTERESTS)[: MAX_INTERESTS] + [INTERESTS[MAX_INTERESTS]])

# ── HTTP ─────────────────────────────────────────────────────────────────

@pytest.fixture
async def session():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as current:
        yield current
    await engine.dispose()

@pytest.fixture
async def client(session):
    async def override_session():
        yield session

    app.dependency_overrides[get_async_session] = override_session

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as current:
        yield current

    app.dependency_overrides.clear()

async def make_user(session, interests=None) -> User:
    user = User(
        email=f"{uuid4().hex[:8]}@example.com",
        username="tester",
        password_hash="hash",
        interests=interests or [],
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user

async def test_internal_interests_require_token(client, session):
    user = await make_user(session, ["sport"])

    response = await client.get(f"/internal/users/{user.id}/interests")

    assert response.status_code == 403

async def test_internal_interests_reject_wrong_token(client, session):
    user = await make_user(session, ["sport"])

    response = await client.get(
        f"/internal/users/{user.id}/interests",
        headers={"X-Internal-Token": "wrong"},
    )

    assert response.status_code == 403

async def test_internal_interests_return_user_list(client, session):
    user = await make_user(session, ["sport", "technology"])

    response = await client.get(
        f"/internal/users/{user.id}/interests",
        headers={"X-Internal-Token": settings.internal_token},
    )

    assert response.status_code == 200
    assert response.json() == {
        "user_id": str(user.id),
        "interests": ["sport", "technology"],
    }

async def test_internal_interests_unknown_user_is_404(client):
    response = await client.get(
        f"/internal/users/{uuid4()}/interests",
        headers={"X-Internal-Token": settings.internal_token},
    )

    assert response.status_code == 404

async def test_update_me_saves_interests(client, session):
    user = await make_user(session)

    async def override_user_id():
        return user.id

    from app.api.dependencies import get_current_user_id
    app.dependency_overrides[get_current_user_id] = override_user_id

    try:
        response = await client.patch("/auth/me", json={"interests": ["sport", "science"]})
    finally:
        app.dependency_overrides.pop(get_current_user_id, None)

    assert response.status_code == 200
    assert response.json()["interests"] == ["sport", "science"]

    stored = await session.get(User, user.id)
    assert stored.interests == ["sport", "science"]

async def test_update_me_rejects_unknown_interest(client, session):
    user = await make_user(session)

    async def override_user_id():
        return user.id

    from app.api.dependencies import get_current_user_id
    app.dependency_overrides[get_current_user_id] = override_user_id

    try:
        response = await client.patch("/auth/me", json={"interests": ["astrology"]})
    finally:
        app.dependency_overrides.pop(get_current_user_id, None)

    assert response.status_code == 422
