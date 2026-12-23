"""Персонализация ленты: интересы + привычки + обратная связь.

Модуль намеренно изолирован: чистые функции ранжирования и кэш сигналов.
Все веса и пределы лежат здесь, в одном месте.
"""

import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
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

# E. Затухание голосов во времени: через 30 дней вес голоса вдвое меньше.
# Свежий дизлайк влияет сильно, старый постепенно отпускает.
VOTE_HALF_LIFE_DAYS = 30.0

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
    # Коэффициент затухания голоса самой статьи (1.0 - только что, ->0 - давно)
    factor_by_url: dict[str, float] = field(default_factory=dict)
    # Сумма голосов по источнику (+1 интересно, -1 не интересно), без затухания
    source_raw: dict[str, float] = field(default_factory=dict)
    # То же по категории статьи на момент голоса
    category_raw: dict[str, float] = field(default_factory=dict)
    # Суммы с затуханием по времени: их использует ранжирование
    source_decayed: dict[str, float] = field(default_factory=dict)
    category_decayed: dict[str, float] = field(default_factory=dict)


def vote_delta(vote: str) -> float:
    return 1.0 if vote == INTERESTING else -1.0


def decay_factor(at: datetime | None, now: datetime | None) -> float:
    """Вес голоса по его возрасту: 1.0 сейчас, 0.5 через полураспад.

    Без отметки времени (старые данные, тесты) голос считается свежим.
    """
    if at is None or now is None:
        return 1.0

    if at.tzinfo is None:
        at = at.replace(tzinfo=timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    age_days = max((now - at).total_seconds() / 86400.0, 0.0)
    return 0.5 ** (age_days / VOTE_HALF_LIFE_DAYS)


def summarize_feedback(
    votes: Iterable[NewsFeedback] = (),
    aggregates: Iterable[NewsFeedback | tuple[str, str | None, str]] | None = None,
    now: datetime | None = None,
) -> FeedbackSummary:
    """Сводит голоса: votes дают my_vote по URL, aggregates - суммы.

    aggregates - все голоса пользователя (объекты NewsFeedback или
    кортежи (source, category, vote)). С отметкой времени голоса
    затухают по возрасту: через VOTE_HALF_LIFE_DAYS вес вдвое меньше.
    Сырые суммы сохраняются рядом с затухшими для панели персонализации.
    """
    votes = list(votes)

    rows: list[tuple[str, str | None, str, datetime | None]] = []

    if aggregates is None:
        for vote in votes:
            rows.append((vote.source, vote.category, vote.vote, vote.updated_at))
    else:
        for item in aggregates:
            if isinstance(item, NewsFeedback):
                rows.append((item.source, item.category, item.vote, item.updated_at))
            else:
                source, category, vote = item
                rows.append((source, category, vote, None))

    summary = FeedbackSummary(
        votes_by_url={vote.article_url: vote.vote for vote in votes},
        factor_by_url={
            vote.article_url: decay_factor(vote.updated_at, now) for vote in votes
        },
    )

    for source, category, vote, at in rows:
        delta = vote_delta(vote)
        decayed = delta * decay_factor(at, now)

        summary.source_raw[source] = summary.source_raw.get(source, 0.0) + delta
        summary.source_decayed[source] = summary.source_decayed.get(source, 0.0) + decayed

        if category:
            summary.category_raw[category] = summary.category_raw.get(category, 0.0) + delta
            summary.category_decayed[category] = (
                summary.category_decayed.get(category, 0.0) + decayed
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


@dataclass
class SignalContribution:
    """Один вклад в итоговый score статьи.

    amount  - начисленные/списанные баллы
    reason  - текстовая причина
    matched - совпавшие интересы или категории (если есть)
    coefficient - применённый коэффициент веса
    source  - источник или тема, к которой относится вклад
    kind    - тип сигнала: interest | habit | article_vote | source | topic
              (Personalization Lab отключает сигналы по этому полю)
    """

    amount: float
    reason: str
    matched: tuple[str, ...] = field(default_factory=tuple)
    coefficient: float = 1.0
    source: str | None = None
    kind: str = "interest"


def score_article(
    article: NewsArticle,
    interests: list[str],
    weights: dict[str, float],
    signals: list[CategorySignal],
    feedback: FeedbackSummary | None = None,
    detail: bool = False,
) -> tuple[float, list] | tuple[float, list[SignalContribution]]:
    """Оценка статьи и причины в порядке вклада (не больше MAX_REASONS).

    При detail=True возвращает структурированные вклады SignalContribution,
    чтобы debug-эндпоинты Personalization Lab могли показать каждый сигнал отдельно.
    При detail=False возвращает прежний формат (score, list[str]).
    """
    feedback = feedback or FeedbackSummary()

    contributions: list[SignalContribution] = []

    # A. Интересы
    matched = interests_matched(article, interests)
    if matched:
        contributions.append(
            SignalContribution(
                amount=INTEREST_MATCH_WEIGHT * len(matched),
                reason=f"matches your interests: {', '.join(matched)}",
                matched=tuple(matched),
                coefficient=INTEREST_MATCH_WEIGHT,
                kind="interest",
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
                SignalContribution(
                    amount=HABIT_MATCH_WEIGHT * weight,
                    reason=f"you often mark {signal.category} habits",
                    matched=(signal.category,),
                    coefficient=HABIT_MATCH_WEIGHT * weight,
                    kind="habit",
                )
            )

    # C. Голос по статье (с затуханием по возрасту голоса)
    own_vote = feedback.votes_by_url.get(article.url)
    own_factor = feedback.factor_by_url.get(article.url, 1.0)

    if own_vote == INTERESTING:
        contributions.append(
            SignalContribution(
                amount=ARTICLE_INTERESTING_BONUS * own_factor,
                reason="you marked this as interesting",
                coefficient=ARTICLE_INTERESTING_BONUS * own_factor,
                kind="article_vote",
            )
        )
    elif own_vote == NOT_INTERESTING:
        contributions.append(
            SignalContribution(
                amount=ARTICLE_NOT_INTERESTING_PENALTY * own_factor,
                reason="you marked this as not interesting",
                coefficient=ARTICLE_NOT_INTERESTING_PENALTY * own_factor,
                kind="article_vote",
            )
        )

    # C. Симпатия к источнику: голос самой статьи в сумму не входит
    own_delta = vote_delta(own_vote) * own_factor if own_vote else 0.0
    source_bonus = clamp(
        (feedback.source_decayed.get(article.source, 0.0) - own_delta) * SOURCE_VOTE_WEIGHT,
        -SOURCE_VOTE_CAP,
        SOURCE_VOTE_CAP,
    )
    if source_bonus > 0:
        contributions.append(
            SignalContribution(
                amount=source_bonus,
                reason="you liked similar stories from this source",
                coefficient=SOURCE_VOTE_WEIGHT,
                source=article.source,
                kind="source",
            )
        )
    elif source_bonus < 0:
        contributions.append(
            SignalContribution(
                amount=source_bonus,
                reason="you disliked similar stories from this source",
                coefficient=SOURCE_VOTE_WEIGHT,
                source=article.source,
                kind="source",
            )
        )

    # D. Обратная связь по теме
    if TOPIC_FEEDBACK_ENABLED:
        by_category: dict[str, float] = {}

        for category in article_categories(article, interests, signals, weights):
            raw = feedback.category_decayed.get(category, 0.0)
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
                    SignalContribution(
                        amount=topic_bonus,
                        reason=f"you tend to like {topic_label} stories",
                        coefficient=TOPIC_VOTE_WEIGHT,
                        source=topic_label,
                        kind="topic",
                    )
                )
            elif topic_bonus < 0:
                contributions.append(
                    SignalContribution(
                        amount=topic_bonus,
                        reason=f"you tend to dislike {topic_label} stories",
                        coefficient=TOPIC_VOTE_WEIGHT,
                        source=topic_label,
                        kind="topic",
                    )
                )

    score = sum(c.amount for c in contributions)

    reasons = [
        c.reason
        for c in sorted(contributions, key=lambda c: c.amount, reverse=True)
    ][:MAX_REASONS]

    if detail:
        return score, contributions
    else:
        return score, reasons


def rank_articles(
    articles: list[NewsArticle],
    interests: list[str],
    signals: list[CategorySignal],
    votes: Iterable[NewsFeedback] = (),
    aggregates: Iterable[NewsFeedback | tuple[str, str | None, str]] | None = None,
    now: datetime | None = None,
    detail: bool = False,
) -> list[tuple[NewsArticle, float, list] | tuple[NewsArticle, float, list[SignalContribution]]]:
    """Статьи, отсортированные по релевантности (новые впереди при равенстве).

    Чистая функция: все сигналы приходят аргументами, без БД и сети.
    Без голосов результат совпадает с ранжированием только по интересам
    и привычкам. now включает затухание голосов по возрасту.
    detail=True передаёт в score_article флаг детализации: третий элемент
    кортежа становится списком SignalContribution вместо list[str].
    """
    weights = category_weight(signals)
    feedback = summarize_feedback(votes, aggregates, now=now)

    scored = [
        (article, *score_article(article, interests, weights, signals, feedback, detail=detail))
        for article in articles
    ]
    # score desc, затем seen_at desc
    scored.sort(key=lambda item: (item[1], item[0].seen_at), reverse=True)

    return scored


# ── Снимок персонализации (панель) ──────────────────────────────────────


@dataclass
class WeightRow:
    """Вес одного источника сигнала: как накапливался и что дал в очках."""

    name: str
    # Сырая сумма голосов (+1 интересно, -1 не интересно)
    raw: float
    # То же с затуханием по возрасту голосов
    decayed: float
    # Итоговый вклад в очко статьи (после множителя и кэпа)
    applied: float


@dataclass
class VoteEvent:
    """Один голос пользователя для ленты событий панели."""

    title: str
    source: str
    category: str | None
    vote: str
    at: datetime | None
    # Текущий вес голоса: 1.0 свежий, 0.5 через полураспад
    factor: float


@dataclass
class PersonalizationSnapshot:
    interests: list[str]
    signals: list[CategorySignal]
    sources: list[WeightRow]
    categories: list[WeightRow]
    events: list[VoteEvent]


def weight_config() -> dict[str, float]:
    """Текущие константы ранжирования: их показывает панель."""
    return {
        "interest_match_weight": INTEREST_MATCH_WEIGHT,
        "habit_match_weight": HABIT_MATCH_WEIGHT,
        "article_interesting_bonus": ARTICLE_INTERESTING_BONUS,
        "article_not_interesting_penalty": ARTICLE_NOT_INTERESTING_PENALTY,
        "source_vote_weight": SOURCE_VOTE_WEIGHT,
        "source_vote_cap": SOURCE_VOTE_CAP,
        "topic_vote_weight": TOPIC_VOTE_WEIGHT,
        "topic_vote_cap": TOPIC_VOTE_CAP,
        "vote_half_life_days": VOTE_HALF_LIFE_DAYS,
    }


def build_snapshot(
    interests: list[str],
    signals: list[CategorySignal],
    votes: Iterable[NewsFeedback] = (),
    now: datetime | None = None,
) -> PersonalizationSnapshot:
    """Снимок сигналов пользователя: что влияет на ленту прямо сейчас."""
    votes = list(votes)
    feedback = summarize_feedback(votes, aggregates=None, now=now)

    sources = [
        WeightRow(
            name=source,
            raw=feedback.source_raw[source],
            decayed=decayed,
            applied=clamp(decayed * SOURCE_VOTE_WEIGHT, -SOURCE_VOTE_CAP, SOURCE_VOTE_CAP),
        )
        for source, decayed in feedback.source_decayed.items()
    ]
    sources.sort(key=lambda row: abs(row.decayed), reverse=True)

    categories = [
        WeightRow(
            name=category,
            raw=feedback.category_raw[category],
            decayed=decayed,
            applied=clamp(decayed * TOPIC_VOTE_WEIGHT, -TOPIC_VOTE_CAP, TOPIC_VOTE_CAP)
            if TOPIC_FEEDBACK_ENABLED
            else 0.0,
        )
        for category, decayed in feedback.category_decayed.items()
    ]
    categories.sort(key=lambda row: abs(row.decayed), reverse=True)

    events = [
        VoteEvent(
            title=vote.article_title,
            source=vote.source,
            category=vote.category,
            vote=vote.vote,
            at=vote.updated_at,
            factor=decay_factor(vote.updated_at, now),
        )
        for vote in votes
    ]
    events.sort(key=lambda event: event.at or datetime.min.replace(tzinfo=timezone.utc))

    return PersonalizationSnapshot(
        interests=list(interests),
        signals=list(signals),
        sources=sources,
        categories=categories,
        events=events,
    )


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
