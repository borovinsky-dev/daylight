"""Тесты Personalization Lab: debug-эндпоинты и симуляция."""

import pytest
from datetime import datetime, timezone
from uuid import UUID

from httpx import ASGITransport, AsyncClient

from app.clients.interests import InterestsClient
from app.clients.signals import SignalsClient
from app.core.config import settings
from app.db.database import get_async_session
from app.main import app
from app.models.base import Base
from app.models.news import NewsArticle
from app.repositories.news import NewsRepository


USER_ID = "00000000-0000-0000-0000-000000000001"


def datetime_now():
    return datetime.now(timezone.utc)


@pytest.fixture
async def session():
    from sqlalchemy.ext.asyncio import AsyncSession

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as current:
        yield current
    await engine.dispose()


from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """Не ходим в identity-service и calendar-service."""

    async def empty_signals(self, user_id, days):
        return []

    async def empty_interests(self, user_id):
        return [], True

    monkeypatch.setattr(SignalsClient, 'fetch', empty_signals)
    monkeypatch.setattr(InterestsClient, 'fetch', empty_interests)


@pytest.fixture(autouse=True)
def enable_debug(monkeypatch):
    """Включаем debug-эндпоинты для тестов."""
    monkeypatch.setattr(settings, "debug", True)


def make_app_client(session):
    async def override_session():
        yield session

    app.dependency_overrides[get_async_session] = override_session
    return app


async def _call_endpoint(method, path, session, **kwargs):
    make_app_client(session)
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            if method == "get":
                response = await client.get(path, headers={"X-User-Id": USER_ID}, **kwargs)
            else:
                response = await client.post(path, json=kwargs.get("json", {}), headers={"X-User-Id": USER_ID})
        return response
    finally:
        app.dependency_overrides.clear()


# ── debug_decay ──────────────────────────────────────────────────────────

async def test_debug_decay_returns_empty_when_no_votes(session):
    response = await _call_endpoint("get", "/news/debug/decay", session)
    assert response.status_code == 200
    assert response.json() == []


async def test_debug_decay_returns_votes_with_factor(session):
    article = NewsArticle(
        url="https://example.com/article",
        title="Test Article",
        source="example.com",
        seen_at=datetime_now(),
        fetched_at=datetime_now(),
    )
    session.add(article)
    await session.commit()

    repo = NewsRepository(session)
    await repo.upsert_vote(
        user_id=UUID(USER_ID),
        article_url=article.url,
        article_title=article.title,
        source=article.source,
        category="technology",
        vote="interesting",
    )

    response = await _call_endpoint("get", "/news/debug/decay", session)
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 1
    assert rows[0]["vote"] == "interesting"
    assert rows[0]["factor"] == pytest.approx(1.0)
    assert rows[0]["age_days"] == pytest.approx(0.0, abs=0.1)


async def test_debug_decay_disabled_when_debug_false(session, monkeypatch):
    monkeypatch.setattr(settings, "debug", False)
    response = await _call_endpoint("get", "/news/debug/decay", session)
    assert response.status_code == 404


# ── debug_signals ───────────────────────────────────────────────────────

async def test_debug_signals_returns_structure(session):
    response = await _call_endpoint("get", "/news/debug/signals", session)
    assert response.status_code == 200
    body = response.json()
    assert "interests" in body
    assert "habits" in body
    assert "feedback" in body
    assert "events" in body
    assert body["feedback"]["like_count"] == 0
    assert body["feedback"]["dislike_count"] == 0


# ── simulate ────────────────────────────────────────────────────────────

async def test_simulate_returns_articles(session):
    article = NewsArticle(
        url="https://example.com/test",
        title="Test Story",
        source="example.com",
        seen_at=datetime_now(),
        fetched_at=datetime_now(),
    )
    session.add(article)
    await session.commit()

    response = await _call_endpoint(
        "post", "/news/debug/simulate", session,
        json={"toggles": {"interests": False, "habits": False}, "age_days": 0},
    )
    assert response.status_code == 200
    body = response.json()
    assert "articles" in body
    assert "toggles" in body
    assert "explanation" in body


# ── rank_articles detail mode ─────────────────────────────────────────

async def test_detail_mode_returns_contributions(session):
    from app.services.personalization import rank_articles

    articles = [
        NewsArticle(
            url=f"https://example.com/{i}",
            title=f"Test Article {i}",
            source="example.com",
            seen_at=datetime_now(),
            fetched_at=datetime_now(),
        )
        for i in range(3)
    ]

    ranked = rank_articles(articles, interests=["test"], signals=[], detail=True)

    assert len(ranked) == 3
    article, score, contributions = ranked[0]
    assert score > 0
    assert isinstance(contributions, list)
    for c in contributions:
        assert hasattr(c, "amount")
        assert hasattr(c, "reason")
        assert hasattr(c, "kind")


async def test_detail_mode_preserves_existing_behavior(session):
    from app.services.personalization import rank_articles

    articles = [
        NewsArticle(
            url="https://example.com/article",
            title="Test Story",
            source="example.com",
            seen_at=datetime_now(),
            fetched_at=datetime_now(),
        )
    ]

    ranked = rank_articles(articles, interests=["test"], signals=[], detail=False)

    assert len(ranked) == 1
    article, score, reasons = ranked[0]
    assert isinstance(reasons, list)
    assert all(isinstance(r, str) for r in reasons)


async def test_simulate_disabling_signal_changes_score(session):
    from app.services.personalization import rank_articles

    articles = [
        NewsArticle(
            url="https://example.com/sport",
            title="Sport Story",
            source="example.com",
            seen_at=datetime_now(),
            fetched_at=datetime_now(),
        )
    ]

    with_interests = rank_articles(articles, interests=["sport"], signals=[], detail=False)
    score_with = with_interests[0][1]

    without_interests = rank_articles(articles, interests=[], signals=[], detail=False)
    score_without = without_interests[0][1]

    assert score_with > score_without
    assert score_with == pytest.approx(2.0)
    assert score_without == pytest.approx(0.0)


async def test_signal_contribution_has_kind(session):
    from app.services.personalization import rank_articles

    articles = [
        NewsArticle(
            url="https://example.com/sport",
            title="Sport Story",
            source="sport.com",
            seen_at=datetime_now(),
            fetched_at=datetime_now(),
        )
    ]

    ranked = rank_articles(articles, interests=["sport"], signals=[], detail=True)
    _, _, contributions = ranked[0]

    interest_contribs = [c for c in contributions if c.kind == "interest"]
    assert len(interest_contribs) == 1
    assert interest_contribs[0].amount == pytest.approx(2.0)
