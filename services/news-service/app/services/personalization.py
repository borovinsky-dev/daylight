"""Персонализация ленты: интересы + привычки + обратная связь.

Модуль намеренно изолирован: чистые функции ранжирования и кэш сигналов.
Все веса и пределы лежат здесь, в одном месте.
"""

import time
from dataclasses import dataclass, field
from typing import Iterable

from app.clients.signals import CategorySignal
from app.models.news import NewsArticle, NewsFeedback


# ── Веса и пределы ранжирования ──────────────────────────────────────────

# A. Интересы профиля
INTEREST_MATCH_WEIGHT = 2.0

# B. Привычки
HABIT_MATCH_WEIGHT = 1.5

# C. Обратная связь по статье и источнику
ARTICLE_INTERESTING_BONUS = 2.0
ARTICLE_NOT_INTERESTING_PENALTY = -5.0
SOURCE_VOTE_WEIGHT = 0.5
SOURCE_VOTE_CAP = 2.0

# D. Обратная связь по теме (категория из ранжирования)
TOPIC_FEEDBACK_ENABLED = True
TOPIC_VOTE_WEIGHT = 0.5
TOPIC_VOTE_CAP = 1.5

# Сколько причин показывать на карточку
MAX_REASONS = 3

INTERESTING = "interesting"
NOT_INTERESTING = "not_interesting"
VOTES: tuple[str, ...] = (INTERESTING, NOT_INTERESTING)


# ── Обратная связь ───────────────────────────────────────────────────────


@dataclass
class FeedbackSummary:
    """Голоса пользователя, сведённые для ранжирования."""

    votes_by_url: dict[str, str] = field(default_factory=dict)
    # Сумма голосов по источнику (+1 интересно, -1 не интересно)
    source_raw: dict[str, float] = field(default_factory=dict)
    # То же по категории статьи на момент голоса
    category_raw: dict[str, float] = field(default_factory=dict)


def vote_delta(vote: str) -> float:
    return 1.0 if vote == INTERESTING else -1.0


def summarize_feedback(
    votes: Iterable[NewsFeedback] = (),
    aggregates: Iterable[tuple[str, str | None, str]] | None = None,
) -> FeedbackSummary:
    """Сводит голоса: votes дают my_vote по URL, aggregates - суммы.

    aggregates (source, category, vote) - все голоса пользователя,
    полученные отдельным запросом. Если не переданы, берутся из votes.
    """
    votes = list(votes)

    rows = (
        list(aggregates)
        if aggregates is not None
        else [(vote.source, vote.category, vote.vote) for vote in votes]
    )

    summary = FeedbackSummary(
        votes_by_url={vote.article_url: vote.vote for vote in votes},
    )

    for source, category, vote in rows:
        delta = vote_delta(vote)
        summary.source_raw[source] = summary.source_raw.get(source, 0.0) + delta

        if category:
            summary.category_raw[category] = (
                summary.category_raw.get(category, 0.0) + delta
            )

    return summary


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


# ── Категории статьи ─────────────────────────────────────────────────────

# Категории привычек, которым соответствуют несколько интересов.
# Остальные категории совпадают с интересом того же названия.
HABIT_CATEGORY_INTERESTS: dict[str, tuple[str, ...]] = {
    "culture": (
        "art",
        "music",
        "film",
        "literature",
        "theater",
        "dance",
        "books",
        "anime",
        "tv",
    ),
    "creativity": ("art", "design", "photography", "music"),
    "social": ("politics", "psychology", "religion"),
    "career": ("business", "finance", "education"),
    "mindfulness": ("wellness", "psychology"),
    "nature": ("nature", "animals", "environment", "astronomy", "space"),
    "education": ("education", "science", "history"),
    "finance": ("finance",),
    "travel": ("travel", "architecture"),
    "cooking": ("cooking",),
}


def category_interests(category: str) -> tuple[str, ...]:
    """Интересы, соответствующие категории привычки."""
    return HABIT_CATEGORY_INTERESTS.get(category, (category,))


def interests_matched(article: NewsArticle, interests: list[str]) -> list[str]:
    """Интересы, которые встречаются в тексте статьи (title/source).

    Сравнение без учёта регистра, по целым словам: 'art' не должен
    совпадать с 'startup'.
    """
    haystack = f"{article.title} {article.source}".casefold()
    words = {word.strip(".,:;!?()[]\"'") for word in haystack.split()}

    return [interest for interest in interests if interest.casefold() in words]


def category_weight(signals: list[CategorySignal]) -> dict[str, float]:
    """Вес категории по сигналам привычек: больше отметок, выше вес."""
    max_marks = max((signal.marks for signal in signals), default=0)
    if max_marks <= 0:
        return {}

    return {signal.category: signal.marks / max_marks for signal in signals}


def article_categories(
    article: NewsArticle,
    interests: list[str],
    signals: list[CategorySignal],
    weights: dict[str, float] | None = None,
) -> list[str]:
    """Темы статьи, определённые ранжированием: интересы и привычки.

    Произвольные слова заголовка категорией не считаются.
    """
    weights = weights if weights is not None else category_weight(signals)

    categories = list(interests_matched(article, interests))
    haystack = f"{article.title} {article.source}".casefold()

    for signal in signals:
        if weights.get(signal.category, 0) <= 0:
            continue
        if signal.category in categories:
            continue
        if any(topic in haystack for topic in category_interests(signal.category)):
            categories.append(signal.category)

    return categories


def article_category(
    article: NewsArticle,
    interests: list[str],
    signals: list[CategorySignal],
) -> str | None:
    """Основная тема статьи для снимка в голосе."""
    categories = article_categories(article, interests, signals)
    return categories[0] if categories else None


# ── Скоринг ──────────────────────────────────────────────────────────────


def score_article(
    article: NewsArticle,
    interests: list[str],
    weights: dict[str, float],
    signals: list[CategorySignal],
    feedback: FeedbackSummary | None = None,
) -> tuple[float, list[str]]:
    """Оценка статьи и причины в порядке вклада (не больше MAX_REASONS)."""
    feedback = feedback or FeedbackSummary()

    # (вклад, причина)
    contributions: list[tuple[float, str]] = []

    # A. Интересы
    matched = interests_matched(article, interests)
    if matched:
        contributions.append(
            (
                INTEREST_MATCH_WEIGHT * len(matched),
                f"matches your interests: {', '.join(matched)}",
            )
        )

    # B. Привычки
    haystack = f"{article.title} {article.source}".casefold()
    for signal in signals:
        weight = weights.get(signal.category, 0)
        if weight <= 0:
            continue

        if any(topic in haystack for topic in category_interests(signal.category)):
            contributions.append(
                (
                    HABIT_MATCH_WEIGHT * weight,
                    f"you often mark {signal.category} habits",
                )
            )

    # C. Голос по статье
    own_vote = feedback.votes_by_url.get(article.url)
    if own_vote == INTERESTING:
        contributions.append(
            (ARTICLE_INTERESTING_BONUS, "you marked this as interesting")
        )
    elif own_vote == NOT_INTERESTING:
        contributions.append(
            (ARTICLE_NOT_INTERESTING_PENALTY, "you marked this as not interesting")
        )

    # C. Симпатия к источнику: голос самой статьи в сумму не входит
    own_delta = vote_delta(own_vote) if own_vote else 0.0
    source_bonus = clamp(
        (feedback.source_raw.get(article.source, 0.0) - own_delta) * SOURCE_VOTE_WEIGHT,
        -SOURCE_VOTE_CAP,
        SOURCE_VOTE_CAP,
    )
    if source_bonus > 0:
        contributions.append(
            (source_bonus, "you liked similar stories from this source")
        )
    elif source_bonus < 0:
        contributions.append(
            (source_bonus, "you disliked similar stories from this source")
        )

    # D. Обратная связь по теме
    if TOPIC_FEEDBACK_ENABLED:
        by_category: dict[str, float] = {}

        for category in article_categories(article, interests, signals, weights):
            raw = feedback.category_raw.get(category, 0.0)
            if raw == 0:
                continue
            by_category[category] = clamp(
                raw * TOPIC_VOTE_WEIGHT,
                -TOPIC_VOTE_CAP,
                TOPIC_VOTE_CAP,
            )

        topic_bonus = clamp(
            sum(by_category.values()),
            -TOPIC_VOTE_CAP,
            TOPIC_VOTE_CAP,
        )

        if by_category:
            # Самая влиятельная тема - для текста причины.
            topic_label = max(by_category, key=lambda key: abs(by_category[key]))

            if topic_bonus > 0:
                contributions.append(
                    (topic_bonus, f"you tend to like {topic_label} stories")
                )
            elif topic_bonus < 0:
                contributions.append(
                    (topic_bonus, f"you tend to dislike {topic_label} stories")
                )

    score = sum(contribution for contribution, _ in contributions)

    reasons = [
        reason
        for _, reason in sorted(contributions, key=lambda item: item[0], reverse=True)
    ][:MAX_REASONS]

    return score, reasons


def rank_articles(
    articles: list[NewsArticle],
    interests: list[str],
    signals: list[CategorySignal],
    votes: Iterable[NewsFeedback] = (),
    aggregates: Iterable[tuple[str, str | None, str]] | None = None,
) -> list[tuple[NewsArticle, float, list[str]]]:
    """Статьи, отсортированные по релевантности (новые впереди при равенстве).

    Чистая функция: все сигналы приходят аргументами, без БД и сети.
    Без голосов результат совпадает с ранжированием только по интересам
    и привычкам.
    """
    weights = category_weight(signals)
    feedback = summarize_feedback(votes, aggregates)

    scored = [
        (article, *score_article(article, interests, weights, signals, feedback))
        for article in articles
    ]
    # score desc, затем seen_at desc
    scored.sort(key=lambda item: (item[1], item[0].seen_at), reverse=True)

    return scored


# ── Кэш сигналов ──────────────────────────────────────────────────────────


class SignalsCache:
    """Небольшой in-memory кэш сигналов по пользователю.

    Не ходим в calendar-service на каждый запрос ленты: TTL из настроек.
    """

    def __init__(self, ttl_seconds: int):
        self.ttl_seconds = ttl_seconds
        self._entries: dict[str, tuple[float, list[CategorySignal]]] = {}

    def get(self, user_id: str) -> list[CategorySignal] | None:
        entry = self._entries.get(user_id)
        if entry is None:
            return None

        expires_at, signals = entry
        if time.monotonic() >= expires_at:
            self._entries.pop(user_id, None)
            return None

        return signals

    def put(self, user_id: str, signals: list[CategorySignal]) -> None:
        self._entries[user_id] = (time.monotonic() + self.ttl_seconds, signals)
