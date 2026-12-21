"""Тесты персонализации: интересы + сигналы привычек."""

from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app.clients.signals import CategorySignal, SignalsClient
from app.models.news import NewsArticle, NewsFeedback
from app.services.personalization import (
    SignalsCache,
    category_weight,
    interests_matched,
    rank_articles,
)


def make_article(title: str, source: str = "example.com") -> NewsArticle:
    return NewsArticle(
        url=f"https://example.com/{title.replace(' ', '-').lower()}",
        title=title,
        source=source,
        seen_at=datetime(2026, 12, 18, 12, 0, tzinfo=timezone.utc),
        fetched_at=datetime(2026, 12, 18, 12, 0, tzinfo=timezone.utc),
    )


# ── Интересы ────────────────────────────────────────────────────────────


def test_interest_matches_title_case_insensitive():
    article = make_article("New Sport Records Set")
    assert interests_matched(article, ["sport"]) == ["sport"]


def test_interest_does_not_match_partial_word():
    # 'art' не должен совпадать с 'startup'
    article = make_article("Startup raised funds")
    assert interests_matched(article, ["art"]) == []


# ── Веса категорий ─────────────────────────────────────────────────────


def test_category_weight_is_relative():
    weights = category_weight(
        [
            CategorySignal(category="sport", marks=4),
            CategorySignal(category="health", marks=2),
        ]
    )
    assert weights["sport"] == 1.0
    assert weights["health"] == 0.5


def test_category_weight_empty():
    assert category_weight([]) == {}


# ── Ранжирование ────────────────────────────────────────────────────────


def test_rank_articles_prioritizes_interests_and_habits():
    articles = [
        make_article("Weather forecast"),
        make_article("Health tips for the week"),
        make_article("Sport finals tonight"),
    ]
    signals = [CategorySignal(category="sport", marks=5, habits=["Running"])]

    ranked = rank_articles(articles, interests=["sport"], signals=signals)

    assert ranked[0][0].title == "Sport finals tonight"
    assert any("matches your interests" in reason for reason in ranked[0][2])
    assert any("sport habits" in reason for reason in ranked[0][2])
    # Без совпадений статьи всё равно в списке, просто ниже; при равных
    # очках порядок между ними не важен.
    assert {article.title for article, _, _ in ranked[1:]} == {
        "Weather forecast",
        "Health tips for the week",
    }


def test_rank_articles_without_signals_or_interests_keeps_recency():
    newer = make_article("Newer story")
    newer.seen_at = datetime(2026, 12, 18, 15, 0, tzinfo=timezone.utc)
    older = make_article("Older story")
    older.seen_at = datetime(2026, 12, 17, 15, 0, tzinfo=timezone.utc)

    ranked = rank_articles([older, newer], interests=[], signals=[])
    assert [article.title for article, _, _ in ranked] == ["Newer story", "Older story"]


def test_culture_habit_matches_culture_interests():
    # Категория привычки culture покрывает art/music/film/literature.
    article = make_article("New film released")
    signals = [CategorySignal(category="culture", marks=3, habits=["Reading"])]

    ranked = rank_articles([article], interests=[], signals=signals)

    assert any("culture habits" in reason for reason in ranked[0][2])


def test_category_interests_defaults_to_category_itself():
    from app.services.personalization import category_interests

    assert category_interests("sport") == ("sport",)
    assert category_interests("cooking") == ("cooking",)
    # culture покрывает несколько гуманитарных интересов.
    assert {"art", "music", "film", "literature"} <= set(category_interests("culture"))


# ── Обратная связь ─────────────────────────────────────────────────────


def make_vote(
    article: NewsArticle,
    vote: str,
    category: str | None = None,
) -> NewsFeedback:
    return NewsFeedback(
        user_id="00000000-0000-0000-0000-000000000001",
        article_url=article.url,
        article_title=article.title,
        source=article.source,
        category=category,
        vote=vote,
    )


def test_no_votes_keeps_order_identical():
    # Регрессия: без голосов порядок совпадает с ранжированием без фидбека.
    articles = [
        make_article("Weather forecast"),
        make_article("Sport finals tonight"),
        make_article("Health tips for the week"),
    ]
    signals = [CategorySignal(category="sport", marks=5, habits=["Running"])]
    interests = ["sport"]

    baseline = [
        (article.title, score)
        for article, score, _ in rank_articles(articles, interests, signals)
    ]
    with_empty_votes = [
        (article.title, score)
        for article, score, _ in rank_articles(
            articles, interests, signals, votes=[]
        )
    ]

    assert with_empty_votes == baseline


def test_interesting_raises_article_and_source():
    liked = make_article("Liked story", source="liked.com")
    sibling = make_article("Sibling story", source="liked.com")
    neutral = make_article("Neutral story", source="other.com")

    ranked = rank_articles(
        [neutral, sibling, liked],
        interests=[],
        signals=[],
        votes=[make_vote(liked, "interesting")],
    )

    titles = [article.title for article, _, _ in ranked]
    assert titles[0] == "Liked story"
    # Тот же источник получает небольшой плюс, чужой - нет.
    assert titles[1] == "Sibling story"
    assert titles[2] == "Neutral story"


def test_not_interesting_lowers_but_keeps_article():
    disliked = make_article("Disliked story")
    neutral = make_article("Neutral story")

    ranked = rank_articles(
        [disliked, neutral],
        interests=[],
        signals=[],
        votes=[make_vote(disliked, "not_interesting")],
    )

    titles = [article.title for article, _, _ in ranked]
    assert titles == ["Neutral story", "Disliked story"]
    # Статья не исчезла из ленты.
    assert len(ranked) == 2


def test_disliked_strong_match_goes_below_plain_article():
    # Интерес + привычка дают 2 + 1.5 = 3.5, дизлайк -5 => -1.5.
    strong = make_article("Sport finals tonight")
    plain = make_article("Weather forecast")
    signals = [CategorySignal(category="sport", marks=5, habits=["Running"])]

    ranked = rank_articles(
        [strong, plain],
        interests=["sport"],
        signals=signals,
        votes=[make_vote(strong, "not_interesting")],
    )

    assert [article.title for article, _, _ in ranked][0] == "Weather forecast"


def test_interest_habit_and_like_goes_first():
    best = make_article("Sport finals tonight")
    other = make_article("Sport results")
    signals = [CategorySignal(category="sport", marks=5, habits=["Running"])]

    ranked = rank_articles(
        [other, best],
        interests=["sport"],
        signals=signals,
        votes=[make_vote(best, "interesting")],
    )

    assert ranked[0][0].title == "Sport finals tonight"
    assert ranked[0][1] == 3.5 + 2.0  # A + B + C(статья)


def test_changing_vote_changes_order():
    first = make_article("First story")
    second = make_article("Second story")

    liked = rank_articles(
        [first, second],
        interests=[],
        signals=[],
        votes=[make_vote(first, "interesting")],
    )
    changed = rank_articles(
        [first, second],
        interests=[],
        signals=[],
        votes=[make_vote(first, "not_interesting")],
    )

    assert liked[0][0].title == "First story"
    assert changed[0][0].title == "Second story"


def test_topic_feedback_shifts_other_articles_of_category():
    voted = make_article("Sport finals")
    related = make_article("More sport news")
    unrelated = make_article("Weather forecast")

    # Тема sport определяется интересом.
    ranked = rank_articles(
        [unrelated, related],
        interests=["sport"],
        signals=[],
        votes=[],
        aggregates=[
            (voted.source, "sport", "interesting"),
            (voted.source, "sport", "interesting"),
            (voted.source, "sport", "interesting"),
            (voted.source, "sport", "interesting"),
        ],
    )

    # related совпадает по интересу (+2) и получает тему (+1.5, предел),
    # а вся статья-источник четырёх голосов - симпатию к источнику (2.0, предел) и тему.
    related_entry = next(item for item in ranked if item[0].title == "More sport news")
    assert related_entry[1] == pytest.approx(2.0 + 1.5 + 2.0)


def test_topic_feedback_can_be_disabled(monkeypatch):
    from app.services import personalization

    article = make_article("Sport finals")

    # Голос от чужого источника: C по источнику не срабатывает,
    # остаётся только тема sport для блока D.
    monkeypatch.setattr(personalization, "TOPIC_FEEDBACK_ENABLED", False)
    ranked = rank_articles(
        [article],
        interests=["sport"],
        signals=[],
        votes=[],
        aggregates=[("other.com", "sport", "interesting")],
    )

    # Без блока D остаётся только A: 2.0 за интерес.
    assert ranked[0][1] == 2.0


def test_votes_work_without_services():
    # identity и calendar недоступны: интересов и привычек нет, голос работает.
    article = make_article("Only story")
    other = make_article("Other story")

    ranked = rank_articles(
        [other, article],
        interests=[],
        signals=[],
        votes=[make_vote(article, "interesting")],
    )

    assert ranked[0][0].title == "Only story"


def test_reasons_are_combined_and_limited():
    article = make_article("Sport finals")
    signals = [CategorySignal(category="sport", marks=5, habits=["Running"])]

    ranked = rank_articles(
        [article],
        interests=["sport"],
        signals=signals,
        votes=[make_vote(article, "interesting")],
    )

    reasons = ranked[0][2]
    assert len(reasons) <= 3
    joined = " ".join(reasons)
    assert "matches your interests" in joined
    assert "sport habits" in joined
    assert "marked this as interesting" in joined


# ── Затухание по времени ───────────────────────────────────────────────


def test_decay_factor_halves_at_half_life():
    from app.services.personalization import decay_factor

    now = datetime(2026, 12, 18, tzinfo=timezone.utc)
    fresh = now - timedelta(days=0)
    half = now - timedelta(days=30)
    two = now - timedelta(days=60)

    assert decay_factor(None, now) == 1.0
    assert decay_factor(fresh, now) == pytest.approx(1.0)
    assert decay_factor(half, now) == pytest.approx(0.5)
    assert decay_factor(two, now) == pytest.approx(0.25)


def test_decay_factor_never_exceeds_one_for_future():
    from app.services.personalization import decay_factor

    now = datetime(2026, 12, 18, tzinfo=timezone.utc)
    assert decay_factor(now + timedelta(days=5), now) == 1.0


def test_old_dislike_weighs_less_than_fresh():
    from app.services.personalization import decay_factor

    now = datetime(2026, 12, 18, tzinfo=timezone.utc)
    old = now - timedelta(days=90)

    # Через три полураспада старый голос почти отпустил.
    assert decay_factor(old, now) == pytest.approx(0.125)


def test_rank_uses_decayed_votes():
    now = datetime(2026, 12, 18, tzinfo=timezone.utc)
    article = make_article("Only story")

    fresh_vote = make_vote(article, "not_interesting")
    fresh_vote.updated_at = now

    old_vote = make_vote(article, "not_interesting")
    old_vote.updated_at = now - timedelta(days=90)

    fresh = rank_articles([article], interests=[], signals=[], votes=[fresh_vote], now=now)
    old = rank_articles([article], interests=[], signals=[], votes=[old_vote], now=now)

    # Свежий дизлайк -5, старый - только -5 * 0.125.
    assert fresh[0][1] == pytest.approx(-5.0)
    assert old[0][1] == pytest.approx(-0.625)


# ── Снимок персонализации ─────────────────────────────────────────────


def test_snapshot_keeps_raw_and_decayed():
    from app.services.personalization import build_snapshot

    now = datetime(2026, 12, 18, tzinfo=timezone.utc)
    article = make_article("Liked story", source="liked.com")
    vote = make_vote(article, "interesting", category="sport")
    vote.updated_at = now - timedelta(days=30)

    snapshot = build_snapshot(interests=["sport"], signals=[], votes=[vote], now=now)

    source = snapshot.sources[0]
    assert source.name == "liked.com"
    assert source.raw == 1.0
    assert source.decayed == pytest.approx(0.5)

    category = snapshot.categories[0]
    assert category.name == "sport"
    assert category.decayed == pytest.approx(0.5)

    assert snapshot.events[0].factor == pytest.approx(0.5)


# ── Кэш сигналов ───────────────────────────────────────────────────────


def test_signals_cache_roundtrip_and_expiry(monkeypatch):
    cache = SignalsCache(ttl_seconds=10)
    signals = [CategorySignal(category="sport", marks=1)]

    cache.put("user-1", signals)
    assert cache.get("user-1") == signals
    assert cache.get("user-2") is None

    # Время идёт вперёд: запись истекает
    import time as time_module

    real_monotonic = time_module.monotonic
    monkeypatch.setattr(
        "app.services.personalization.time.monotonic",
        lambda: real_monotonic() + 11,
    )
    assert cache.get("user-1") is None


# ── Клиент сигналов ────────────────────────────────────────────────────


async def test_signals_client_parses_response():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["X-Internal-Token"] == "secret"
        assert request.url.params["days"] == "7"
        return httpx.Response(
            200,
            json={
                "user_id": "00000000-0000-0000-0000-000000000001",
                "days": 7,
                "categories": [
                    {"category": "sport", "marks": 3, "habits": ["Running"]},
                ],
            },
        )

    client = SignalsClient(
        base_url="http://calendar",
        token="secret",
        transport=httpx.MockTransport(handler),
    )

    signals = await client.fetch("00000000-0000-0000-0000-000000000001", 7)
    assert signals == [CategorySignal(category="sport", marks=3, habits=["Running"])]


async def test_signals_client_degrades_on_error():
    client = SignalsClient(
        base_url="http://calendar",
        token="secret",
        transport=httpx.MockTransport(lambda request: httpx.Response(503)),
    )
    assert await client.fetch("user", 7) == []


async def test_signals_client_degrades_on_timeout():
    def raise_timeout(request):
        raise httpx.TimeoutException("timeout")

    client = SignalsClient(
        base_url="http://calendar",
        token="secret",
        transport=httpx.MockTransport(raise_timeout),
    )
    assert await client.fetch("user", 7) == []


# ── Клиент интересов ────────────────────────────────────────────────────


async def test_interests_client_sends_internal_token():
    from app.clients.interests import InterestsClient

    seen: dict[str, str] = {}

    def handler(request):
        seen["token"] = request.headers.get("X-Internal-Token", "")
        return httpx.Response(
            200,
            json={"user_id": "user-1", "interests": ["sport"]},
        )

    client = InterestsClient(
        base_url="http://identity",
        token="secret",
        transport=httpx.MockTransport(handler),
    )

    interests, available = await client.fetch("user-1")

    assert seen["token"] == "secret"
    assert interests == ["sport"]
    assert available is True


async def test_interests_client_degrades_on_error():
    from app.clients.interests import InterestsClient

    client = InterestsClient(
        base_url="http://identity",
        token="secret",
        transport=httpx.MockTransport(lambda request: httpx.Response(503)),
    )

    assert await client.fetch("user") == ([], False)


async def test_interests_client_degrades_on_timeout():
    from app.clients.interests import InterestsClient

    def raise_timeout(request):
        raise httpx.TimeoutException("timeout")

    client = InterestsClient(
        base_url="http://identity",
        token="secret",
        transport=httpx.MockTransport(raise_timeout),
    )

    assert await client.fetch("user") == ([], False)
