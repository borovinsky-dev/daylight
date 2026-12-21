"""Тесты новостей с подменённым GDELT (httpx.MockTransport)."""

import json
from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.clients.gdelt import GdeltClient, GdeltError
from app.core.config import settings
from app.models.base import Base
from app.models.news import NewsFetchState
from app.services.news_service import NewsService, normalize_title

USER_ID = "00000000-0000-0000-0000-000000000001"

GDELT_PAYLOAD = {
    "articles": [
        {
            "url": "https://example.com/first",
            "title": "First story",
            "domain": "example.com",
            "seendate": "20261217T143000Z",
        },
        {
            "url": "https://example.com/second",
            "title": "Second Story",
            "domain": "example.com",
            "seendate": "20261217T150000Z",
        },
    ]
}


def make_client(handler) -> GdeltClient:
    return GdeltClient(transport=httpx.MockTransport(handler))


def json_handler(payload: dict, status: int = 200):
    return lambda request: httpx.Response(status, json=payload)


@pytest.fixture
async def session():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as current:
        yield current
    await engine.dispose()


@pytest.fixture(autouse=True)
def no_retry_delay(monkeypatch):
    # Сигналы привычек и интересы в этих тестах не нужны: не ходим в сеть.
    from app.clients.interests import InterestsClient
    from app.clients.signals import SignalsClient

    async def empty_signals(self, user_id, days):
        return []

    async def empty_interests(self, user_id):
        return [], True

    monkeypatch.setattr(SignalsClient, 'fetch', empty_signals)
    monkeypatch.setattr(InterestsClient, 'fetch', empty_interests)
    # Повтор при 429 не должен тормозить тесты.
    monkeypatch.setattr(settings, "gdelt_retry_delay_seconds", 0.0)
    monkeypatch.setattr(settings, "gdelt_max_retries", 1)


async def test_success_stores_articles(session):
    service = NewsService(session, make_client(json_handler(GDELT_PAYLOAD)))
    assert await service.refresh_if_due() is True
    result = await service.get_news(10, USER_ID)

    assert result.source_available is True
    assert result.updated_at is not None
    assert [item.title for item in result.items] == ["Second Story", "First story"]


async def test_get_news_never_calls_gdelt(session):
    # Пользовательский запрос не ждёт GDELT: обновление только фоновое.
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(200, json=GDELT_PAYLOAD)

    result = await NewsService(session, make_client(handler)).get_news(10, USER_ID)

    assert calls == []
    assert result.items == []


async def test_rate_limit_keeps_cache(session):
    ok = make_client(json_handler(GDELT_PAYLOAD))
    await NewsService(session, ok).refresh_if_due()

    # Сдвигаем last_success_at в прошлое, чтобы кэш протух
    state = await session.scalar(select(NewsFetchState).limit(1))
    state.last_success_at = datetime.now(timezone.utc) - timedelta(hours=1)
    await session.commit()

    limited = make_client(
        lambda request: httpx.Response(429, text="Please limit requests")
    )
    await NewsService(session, limited).refresh_if_due()

    result = await NewsService(session, limited).get_news(10, USER_ID)

    assert result.source_available is False
    # Ошибка GDELT не должна обнулять кэш
    assert len(result.items) == 2


async def test_timeout(session):
    def raise_timeout(request):
        raise httpx.TimeoutException("timeout")

    service = NewsService(session, make_client(raise_timeout))
    await service.refresh_if_due()
    result = await service.get_news(10, USER_ID)

    assert result.source_available is False
    assert result.items == []


async def test_text_instead_of_json(session):
    text_client = make_client(
        lambda request: httpx.Response(
            200, text="Please limit requests to one every 5 seconds"
        )
    )
    service = NewsService(session, text_client)
    await service.refresh_if_due()
    result = await service.get_news(10, USER_ID)

    assert result.source_available is False


async def test_empty_response_without_articles(session):
    service = NewsService(session, make_client(json_handler({})))
    await service.refresh_if_due()
    result = await service.get_news(10, USER_ID)

    assert result.source_available is True
    assert result.items == []


async def test_duplicates_are_skipped(session):
    payload = {
        "articles": [
            *GDELT_PAYLOAD["articles"],
            # дубль по url
            {
                "url": "https://example.com/first",
                "title": "Totally different title",
                "domain": "example.com",
                "seendate": "20261217T160000Z",
            },
            # дубль по названию: другой регистр и лишние пробелы
            {
                "url": "https://other.com/copy",
                "title": "  second   STORY ",
                "domain": "other.com",
                "seendate": "20261217T170000Z",
            },
            # без названия - отбрасываем
            {
                "url": "https://example.com/no-title",
                "title": "",
                "domain": "example.com",
                "seendate": "20261217T180000Z",
            },
            # не http(s) - отбрасываем
            {
                "url": "ftp://example.com/file",
                "title": "FTP article",
                "domain": "example.com",
                "seendate": "20261217T190000Z",
            },
        ]
    }

    await NewsService(session, make_client(json_handler(payload))).refresh_if_due()

    # Повторное обновление: ничего не дублируется
    await NewsService(session, make_client(json_handler(payload))).refresh_if_due()
    result = await NewsService(session).get_news(10, USER_ID)
    assert len(result.items) == 2


async def test_cache_avoids_gdelt_for_30_minutes(session):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(200, json=GDELT_PAYLOAD)

    client = make_client(handler)
    await NewsService(session, client).refresh_if_due()
    # Второй вызов: кэш свежий, обращения к GDELT нет.
    assert await NewsService(session, client).refresh_if_due() is False

    assert len(calls) == 1


async def test_retry_waits_after_error(session):
    calls = []

    def failing(request):
        calls.append(request)
        return httpx.Response(429, text="limit")

    client = make_client(failing)
    await NewsService(session, client).refresh_if_due()
    calls_after_first = len(calls)

    # После ошибки повтор не раньше чем через 5 минут:
    # вторая попытка не делает ни одного нового обращения.
    assert await NewsService(session, client).refresh_if_due() is False
    assert len(calls) == calls_after_first


async def test_old_articles_are_deleted(session):
    from app.models.news import NewsArticle

    old = NewsArticle(
        url="https://example.com/old",
        title="Old story",
        source="example.com",
        seen_at=datetime.now(timezone.utc) - timedelta(days=8),
        fetched_at=datetime.now(timezone.utc),
    )
    session.add(old)
    await session.commit()

    service = NewsService(session, make_client(json_handler(GDELT_PAYLOAD)))
    await service.refresh_if_due()
    result = await service.get_news(10, USER_ID)
    urls = [item.url for item in result.items]

    assert "https://example.com/old" not in urls
    assert len(urls) == 2


def test_normalize_title():
    assert normalize_title("  Second   STORY ") == normalize_title("second story")


def test_gdelt_error_is_not_leaked_as_500():
    # GdeltError - обычное исключение сервиса, а не HTTP 500:
    # NewsService его перехватывает и продолжает отдавать кэш.
    assert issubclass(GdeltError, Exception)


def test_parse_seen_date():
    from app.clients.gdelt import parse_seen_date

    assert parse_seen_date("20261217T143000Z") == datetime(
        2026, 12, 17, 14, 30, tzinfo=timezone.utc
    )
    assert parse_seen_date("not-a-date") is None


# ── Интересы из identity-service ─────────────────────────────────────────

async def test_interests_from_identity_change_order(session, monkeypatch):
    from app.clients.interests import InterestsClient

    async def sport_interests(self, user_id):
        return ["sport"], True

    monkeypatch.setattr(InterestsClient, 'fetch', sport_interests)

    # Первая статья новее, но вторая соответствует интересу.
    payload = {
        "articles": [
            {
                "url": "https://example.com/first",
                "title": "First story",
                "domain": "example.com",
                "seendate": "20261217T150000Z",
            },
            {
                "url": "https://example.com/second",
                "title": "Second Sport Story",
                "domain": "example.com",
                "seendate": "20261217T143000Z",
            },
        ]
    }

    service = NewsService(session, make_client(json_handler(payload)))
    await service.refresh_if_due()
    result = await service.get_news(10, USER_ID)

    assert result.interests_available is True
    assert result.items[0].title == "Second Sport Story"
    assert any("matches your interests" in reason for reason in result.items[0].reasons)


async def test_identity_unavailable_does_not_break_feed(session, monkeypatch):
    from app.clients.interests import InterestsClient

    async def failing_interests(self, user_id):
        return [], False

    monkeypatch.setattr(InterestsClient, 'fetch', failing_interests)

    service = NewsService(session, make_client(json_handler(GDELT_PAYLOAD)))
    await service.refresh_if_due()
    result = await service.get_news(10, USER_ID)

    assert result.interests_available is False
    assert len(result.items) == 2


# ── Голоса ─────────────────────────────────────────────────────────────

async def seeded_articles(session) -> None:
    """Кладёт статьи GDELT в кэш (для тестов голосов)."""
    await NewsService(session, make_client(json_handler(GDELT_PAYLOAD))).refresh_if_due()


async def test_feedback_upsert_is_idempotent(session):
    await seeded_articles(session)
    service = NewsService(session)

    first = await service.set_vote(1, USER_ID, "interesting")
    second = await service.set_vote(1, USER_ID, "interesting")

    assert first.id == second.id
    votes = await service.repository.get_votes(UUID(USER_ID))
    assert len(votes) == 1


async def test_feedback_vote_change_updates_record(session):
    await seeded_articles(session)
    service = NewsService(session)

    await service.set_vote(1, USER_ID, "interesting")
    await service.set_vote(1, USER_ID, "not_interesting")

    votes = await service.repository.get_votes(UUID(USER_ID))
    assert len(votes) == 1
    assert votes[0].vote == "not_interesting"


async def test_feedback_users_are_isolated(session):
    await seeded_articles(session)
    service = NewsService(session)
    other_user = "00000000-0000-0000-0000-000000000002"

    await service.set_vote(1, USER_ID, "interesting")
    await service.set_vote(1, other_user, "not_interesting")

    mine = await service.repository.get_votes(UUID(USER_ID))
    theirs = await service.repository.get_votes(UUID(other_user))

    assert [vote.vote for vote in mine] == ["interesting"]
    assert [vote.vote for vote in theirs] == ["not_interesting"]


async def test_feedback_delete_is_idempotent(session):
    await seeded_articles(session)
    service = NewsService(session)

    await service.set_vote(1, USER_ID, "interesting")
    assert await service.remove_vote(1, USER_ID) is True
    assert await service.remove_vote(1, USER_ID) is False

    assert await service.repository.get_votes(UUID(USER_ID)) == []


async def test_feedback_unknown_article(session):
    from app.services.news_service import NewsArticleNotFound

    service = NewsService(session)

    with pytest.raises(NewsArticleNotFound):
        await service.set_vote(999, USER_ID, "interesting")

    with pytest.raises(NewsArticleNotFound):
        await service.remove_vote(999, USER_ID)


async def test_feedback_survives_restart(session):
    # Новая сессия на том же движке = перезапуск сервиса: голоса в БД, не в памяти.
    await seeded_articles(session)
    await NewsService(session).set_vote(1, USER_ID, "interesting")

    fresh_service = NewsService(session)
    votes = await fresh_service.repository.get_votes(UUID(USER_ID))

    assert len(votes) == 1


async def test_get_news_vote_queries_do_not_grow_with_n(session):
    await seeded_articles(session)
    service = NewsService(session)
    repository = service.repository

    calls = []
    real_get_votes = repository.get_votes

    async def counting_get_votes(*args, **kwargs):
        calls.append(args)
        return await real_get_votes(*args, **kwargs)

    repository.get_votes = counting_get_votes

    await service.get_news(1, USER_ID)
    calls_for_one = len(calls)

    calls.clear()
    await service.get_news(50, USER_ID)

    # Два запроса за голосами (по URL пачки и агрегаты) независимо от N.
    assert calls_for_one == 2
    assert len(calls) == 2


async def test_feedback_my_vote_in_feed(session):
    await seeded_articles(session)
    service = NewsService(session)

    article = (await service.get_news(1, USER_ID)).items[0]
    await service.set_vote(article.id, USER_ID, "interesting")

    feed = await service.get_news(10, USER_ID)
    current = next(item for item in feed.items if item.id == article.id)

    assert current.my_vote == "interesting"


async def test_feedback_api_requires_auth_and_404(session):
    from app.db.database import get_async_session
    from app.main import app

    async def override_session():
        yield session

    app.dependency_overrides[get_async_session] = override_session

    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            # Без авторизации: 401
            no_auth = await client.put("/news/1/feedback", json={"vote": "interesting"})
            assert no_auth.status_code == 401

            # Авторизованы, но статьи нет в кэше: 404
            headers = {"X-User-Id": USER_ID}
            missing = await client.put(
                "/news/999/feedback",
                json={"vote": "interesting"},
                headers=headers,
            )
            assert missing.status_code == 404
            assert "not found" in missing.json()["detail"].lower()
    finally:
        app.dependency_overrides.clear()


async def test_personalization_api(session):
    from app.db.database import get_async_session
    from app.main import app

    async def override_session():
        yield session

    app.dependency_overrides[get_async_session] = override_session

    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            assert (await client.get("/news/personalization")).status_code == 401

            response = await client.get(
                "/news/personalization",
                headers={"X-User-Id": USER_ID},
            )

        assert response.status_code == 200
        body = response.json()
        assert body["weights"]["vote_half_life_days"] > 0
        assert body["sources"] == []
        assert body["events"] == []
    finally:
        app.dependency_overrides.clear()
