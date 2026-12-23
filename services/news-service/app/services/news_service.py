"""Новости: кэш в БД, GDELT, защита от параллельных запросов."""

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from typing import Dict
from urllib.parse import urlparse
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.clients.gdelt import GdeltArticle, GdeltClient, GdeltError
from app.clients.interests import InterestsClient
from app.clients.signals import SignalsClient
from app.core.config import settings
from app.models.news import NewsArticle, NewsFeedback
from app.repositories.news import NewsRepository
from app.schemas.debug import (
    DecayDebugOut,
    RankedArticleDebugOut,
    SimulationOut,
    SignalsDebugOut,
)
from app.schemas.news import NewsItemOut, NewsListOut
from app.services.personalization import (
    ARTICLE_INTERESTING_BONUS,
    ARTICLE_NOT_INTERESTING_PENALTY,
    SignalsCache,
    VOTE_HALF_LIFE_DAYS,
    article_category,
    build_snapshot,
    category_interests,
    category_weight,
    decay_factor,
    rank_articles,
    summarize_feedback,
    weight_config,
)

logger = logging.getLogger(__name__)


class NewsArticleNotFound(LookupError):
    """Статьи нет в кэше: голосовать не за что."""

    def __init__(self, article_id: int):
        super().__init__(f"Article {article_id} not found")
        self.article_id = article_id


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(value: datetime | None) -> datetime | None:
    """Гарантирует aware-время в UTC."""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def normalize_title(title: str) -> str:
    """Нормализует название для поиска дубликатов."""
    return " ".join(title.split()).casefold()


def is_http_url(url: str) -> bool:
    parsed = urlparse(url)
    return parsed.scheme in ("http", "https") and bool(parsed.netloc)


class NewsService:
    # Защита от параллельного обновления внутри одного процесса.
    _refresh_lock = asyncio.Lock()

    # Кэш сигналов привычек общий на процесс: живёт между запросами.
    signals_cache = SignalsCache(settings.signals_cache_ttl_seconds)

    def __init__(
        self,
        session: AsyncSession,
        client: GdeltClient | None = None,
        signals_client: SignalsClient | None = None,
        interests_client: InterestsClient | None = None,
    ):
        self.repository = NewsRepository(session)
        self.client = client or GdeltClient()
        self.signals_client = signals_client or SignalsClient()
        self.interests_client = interests_client or InterestsClient()

    async def get_news(self, limit: int, user_id: str) -> NewsListOut:
        # Обновление ленты делает фоновый цикл (app/core/background.py):
        # пользовательский запрос только читает кэш и не ждёт GDELT.
        state = await self.repository.get_fetch_state()

        # Привычки и интересы запрашиваем параллельно: они независимы.
        signals_task = self._get_signals(user_id)
        interests_task = self.interests_client.fetch(user_id)
        signals, (interests, interests_available) = await asyncio.gather(
            signals_task,
            interests_task,
        )

        #Для ранжирования берём больше статей, затем обрезаем до limit.
        articles = await self.repository.list_recent(min(50, max(limit, limit * 2)))

        # Голоса: один запрос на my_vote по показанным URL и один на агрегаты.
        user_uuid = UUID(user_id)
        votes = await self.repository.get_votes(user_uuid, [a.url for a in articles])
        all_votes = await self.repository.get_votes(user_uuid)

        ranked = rank_articles(
            articles,
            interests,
            signals,
            votes=votes,
            aggregates=all_votes,
            now=utcnow(),
        )[:limit]

        my_votes = {vote.article_url: vote.vote for vote in votes}

        return NewsListOut(
            items=[
                NewsItemOut.model_validate(article).model_copy(
                    update={
                        "score": round(score, 2),
                        "reasons": reasons,
                        "my_vote": my_votes.get(article.url),
                    }
                )
                for article, score, reasons in ranked
            ],
            source_available=state.last_error is None,
            interests_available=interests_available,
            updated_at=as_utc(state.last_success_at),
        )

    async def personalization(self, user_id: str):
        """Снимок сигналов для панели: интересы, привычки, веса голосов."""
        signals_task = self._get_signals(user_id)
        interests_task = self.interests_client.fetch(user_id)
        signals, (interests, interests_available) = await asyncio.gather(
            signals_task,
            interests_task,
        )

        votes = await self.repository.get_votes(UUID(user_id))
        snapshot = build_snapshot(interests, signals, votes, now=utcnow())

        return snapshot, interests_available, weight_config()

    async def set_vote(
        self,
        article_id: int,
        user_id: str,
        vote: str,
    ) -> NewsFeedback:
        """Голос по статье из кэша. Категория - снимок темы на момент голоса."""
        article = await self.repository.get_by_id(article_id)
        if article is None:
            raise NewsArticleNotFound(article_id)

        interests, _ = await self.interests_client.fetch(user_id)
        signals = await self._get_signals(user_id)

        return await self.repository.upsert_vote(
            user_id=UUID(user_id),
            article_url=article.url,
            article_title=article.title,
            source=article.source,
            category=article_category(article, interests, signals),
            vote=vote,
        )

    async def remove_vote(self, article_id: int, user_id: str) -> bool:
        article = await self.repository.get_by_id(article_id)
        if article is None:
            raise NewsArticleNotFound(article_id)

        return await self.repository.delete_vote(UUID(user_id), article.url)

    async def _get_signals(self, user_id: str):
        """Привычки: из кэша, иначе короткий запрос к calendar-service."""
        signals = self.signals_cache.get(user_id)
        if signals is None:
            signals = await self.signals_client.fetch(user_id, settings.signals_days)
            self.signals_cache.put(user_id, signals)
        return signals

    # ── Personalization Lab: диагностика ─────────────────────────────────
    # Все методы переиспользуют существующие функции ранжирования и
    # репозитории: никакой параллельной реализации алгоритма.

    async def _fetch_debug_triple(self, user_id: str):
        """Общие данные для debug-эндпоинтов: сигналы, интересы, голоса."""
        user_uuid = UUID(user_id)
        signals_task = self._get_signals(user_id)
        interests_task = self.interests_client.fetch(user_id)
        signals, (interests, interests_available) = await asyncio.gather(
            signals_task,
            interests_task,
        )
        all_votes = await self.repository.get_votes(user_uuid)
        return interests, interests_available, signals, all_votes

    def _ranked_debug_rows(
        self,
        ranked: list,
        limit: int,
    ) -> list[RankedArticleDebugOut]:
        """Превращает результат rank_articles(detail=True) в API-ответ."""
        rows: list[RankedArticleDebugOut] = []
        for idx, (article, score, contributions) in enumerate(ranked[:limit]):
            rows.append(
                RankedArticleDebugOut(
                    id=article.id,
                    title=article.title,
                    url=article.url,
                    source=article.source,
                    seen_at=article.seen_at,
                    score=round(score, 2),
                    position=idx + 1,
                    contributions=[
                        {
                            "amount": round(c.amount, 2),
                            "reason": c.reason,
                            "matched": list(c.matched),
                            "coefficient": round(c.coefficient, 3),
                            "source": c.source,
                            "kind": c.kind,
                        }
                        for c in sorted(
                            contributions, key=lambda c: c.amount, reverse=True
                        )
                    ],
                    reasons=[c.reason for c in contributions[:3]],
                )
            )
        return rows

    async def debug_ranking(
        self,
        user_id: str,
        limit: int,
    ) -> list[RankedArticleDebugOut]:
        """Подробный рейтинг новостей: score и полная расшифровка вкладов."""
        user_uuid = UUID(user_id)
        interests, interests_available, signals, all_votes = await self._fetch_debug_triple(
            user_id
        )

        articles = await self.repository.list_recent(min(50, max(limit, limit * 2)))
        votes = await self.repository.get_votes(user_uuid, [a.url for a in articles])

        ranked = rank_articles(
            articles,
            interests,
            signals,
            votes=votes,
            aggregates=all_votes,
            now=utcnow(),
            detail=True,
        )

        return self._ranked_debug_rows(ranked, limit)

    async def debug_signals(self, user_id: str) -> dict:
        """Сигналы пользователя: интересы, привычки, обратная связь — с деталями."""
        interests, interests_available, signals, all_votes = await self._fetch_debug_triple(
            user_id
        )
        user_uuid = UUID(user_id)

        # Совпадения интересов с текущим кэшем новостей
        articles = await self.repository.list_recent(50)
        interest_matches: list[dict] = []
        for interest in interests:
            matching_ids = [
                article.id
                for article in articles
                if interest.casefold()
                in f"{article.title} {article.source}".casefold().split()
            ]
            if matching_ids:
                interest_matches.append(
                    {"interest": interest, "article_ids": matching_ids}
                )

        # Привычки: вес = marks / maxMarks по формуле существующей
        max_marks = max((s.marks for s in signals), default=0)
        habits = []
        for signal in signals:
            habits.append(
                {
                    "category": signal.category,
                    "marks": signal.marks,
                    "max_marks": max_marks,
                    "weight": round(signal.marks / max_marks, 3) if max_marks else 0.0,
                    "mapping": list(category_interests(signal.category)),
                    "habits": signal.habits,
                }
            )
        habits.sort(key=lambda h: h["weight"], reverse=True)

        # Обратная связь: голоса и их текущий вклад
        feedback = summarize_feedback(all_votes, aggregates=None, now=utcnow())

        events = [
            {
                "article_url": v.article_url,
                "title": v.article_title,
                "vote": v.vote,
                "category": v.category,
                "factor": round(feedback.factor_by_url.get(v.article_url, 1.0), 3),
                "age_days": max(
                    (utcnow() - as_utc(v.updated_at)).total_seconds() / 86400.0, 0.0
                )
                if v.updated_at
                else 0.0,
            }
            for v in all_votes
        ]

        return {
            "interests": interests,
            "interests_available": interests_available,
            "interest_matches": interest_matches,
            "habits": habits,
            "feedback": {
                "like_count": sum(1 for v in all_votes if v.vote == "interesting"),
                "dislike_count": sum(1 for v in all_votes if v.vote == "not_interesting"),
                "source_prefs": {
                    source: round(raw, 3)
                    for source, raw in sorted(
                        feedback.source_raw.items(),
                        key=lambda kv: abs(kv[1]),
                        reverse=True,
                    )
                },
                "topic_prefs": {
                    topic: round(raw, 3)
                    for topic, raw in sorted(
                        feedback.category_decayed.items(),
                        key=lambda kv: abs(kv[1]),
                        reverse=True,
                    )
                },
                "decay_half_life_days": VOTE_HALF_LIFE_DAYS,
            },
            "events": events,
        }

    async def debug_decay(self, user_id: str) -> list[DecayDebugOut]:
        """История голосов и их затухание — с текущим вкладом в score."""
        user_uuid = UUID(user_id)
        votes = await self.repository.get_votes(user_uuid)
        now = utcnow()
        rows: list[DecayDebugOut] = []

        for vote in votes:
            factor = decay_factor(vote.updated_at, now)
            age_days = (
                max((now - as_utc(vote.updated_at)).total_seconds() / 86400.0, 0.0)
                if vote.updated_at
                else 0.0
            )
            delta = 1.0 if vote.vote == "interesting" else -1.0
            original = (
                ARTICLE_INTERESTING_BONUS * factor
                if vote.vote == "interesting"
                else ARTICLE_NOT_INTERESTING_PENALTY * factor
            )
            rows.append(
                DecayDebugOut(
                    article_url=vote.article_url,
                    vote=vote.vote,
                    age_days=round(age_days, 2),
                    factor=round(factor, 4),
                    current_contribution=round(delta * factor, 3),
                    original_contribution=round(original, 2),
                )
            )

        rows.sort(key=lambda r: r.age_days)
        return rows

    async def simulate_personalization(
        self,
        user_id: str,
        toggles: Dict[str, bool],
        age_days: int = 0,
    ) -> SimulationOut:
        """Временная пересчётка: как изменение предпочтений влияет на рейтинг.

        Ничего в БД не сохраняется. Отключение сигнала = убранные из данных
        вклады (интерес/привычка/голос/источник/тема). Возраст голосов меняется
        через `now`: голосы деактивируются на age_days дней, что сдвигает
        затухание, и пересчитывается score.
        """
        interests, interests_available, signals, all_votes = await self._fetch_debug_triple(
            user_id
        )

        # Включаем/выключаем сигналы по переданным переключателям.
        # toggles: interests, habits, votes, source, topic (True = отключён)
        simulated_interests = [] if toggles.get("interests") else interests
        simulated_signals = [] if toggles.get("habits") else signals

        # Голос самой статьи отключается, если включён toggle "votes".
        # Скрываем голоса по URL статьи из `votes` (сам вклад), но агрегаты
        # остаются — симпатия к источнику/теме живёт по умолчанию.
        if toggles.get("votes"):
            filtered_votes = []
        else:
            filtered_votes = all_votes

        # age_days: голоса "стареют" на заданное количество дней, чтобы
        # пересчитать затухание. Простая симуляция — `now` двигаем вперёд.
        effective_now = utcnow() + timedelta(days=age_days)

        # Для симуляции симпатии к источнику и теме нужен суммарный агрегат голосов.
        # Отключение "source"/"topic" — это не вычитание источников, а полное
        # подавление вкладов: их вклад не должен попасть в score статьи.
        # Делается это через filter в _ranked_debug_rows — score пересчитывается
        # ниже, но вклады с kind="source"/"topic" выкидываем из итоговой суммы.
        user_uuid = UUID(user_id)
        articles = await self.repository.list_recent(50)

        # Голос по текущим статьям
        votes = await self.repository.get_votes(user_uuid, [a.url for a in articles])
        if toggles.get("votes"):
            votes = []
            # Агрегаты (источник/тема) для агрегатных вкладов берём без голоса статьи
            # — votes уже пустые, но `aggregates` — это все голоса пользователя.
            # Для полного отключения source/topic мы не можем удалять их из агрегатов,
            # поэтому отключаем поле «source»/«topic» в результирующем наборе строк.

        aggregate_votes = all_votes if not toggles.get("source") and not toggles.get("topic") else []

        ranked = rank_articles(
            articles,
            simulated_interests,
            simulated_signals,
            votes=votes,
            aggregates=aggregate_votes,
            now=effective_now,
            detail=True,
        )

        # Подавление вкладов source/topic при toggles
        rows: list = []
        for article, score, contributions in ranked[:50]:
            kept = [
                c
                for c in contributions
                if not (
                    (toggles.get("source") and c.kind == "source")
                    or (toggles.get("topic") and c.kind == "topic")
                )
            ]
            filtered_score = sum(c.amount for c in kept)
            rows.append((article, filtered_score, kept))

        # Пересортируем по filtered_score, чтобы позиции отражали новые вклады
        rows.sort(key=lambda item: (item[1], item[0].seen_at), reverse=True)

        return SimulationOut(
            user_id=str(user_id),
            toggles=toggles,
            articles=self._ranked_debug_rows(rows, limit=50),
            explanation=(
                "Signals off: "
                + (", ".join(k for k, v in toggles.items() if v) or "none")
                + (f"; votes aged +{age_days}d" if age_days else "")
            ),
        )

    async def refresh_if_due(self) -> bool:
        """Обновляет кэш, если он протух и нет активной паузы после ошибки.

        Вызывается фоновым циклом. Возвращает True, если была попытка.
        """
        async with self._refresh_lock:
            # Повторно проверяем состояние после получения блокировки.
            state = await self.repository.get_fetch_state()

            if not self._should_refresh(state, utcnow()):
                return False

            await self._refresh_locked(state)
            return True

    def _should_refresh(self, state, now: datetime) -> bool:
        last_success_at = as_utc(state.last_success_at)
        last_attempt_at = as_utc(state.last_attempt_at)

        # Успешно обновлённый кэш ещё свежий.
        if last_success_at and now - last_success_at < timedelta(
            minutes=settings.news_cache_ttl_minutes
        ):
            return False

        # После ошибки выдерживаем интервал перед повторной попыткой.
        if (
            state.last_error
            and last_attempt_at
            and now - last_attempt_at
            < timedelta(minutes=settings.news_retry_after_minutes)
        ):
            return False

        return True

    async def _refresh_locked(self, state) -> None:
        """Одна попытка обновления. Вызывается под _refresh_lock."""
        # Сохраняем время попытки до обращения к GDELT.
        state.last_attempt_at = utcnow()
        await self.repository.save_fetch_state(state)

        try:
            raw_articles = await self.client.fetch_articles()

        except GdeltError as exc:
            logger.warning("GDELT refresh failed: %s", exc)

            state.last_error = str(exc)
            await self.repository.save_fetch_state(state)
            return

        try:
            await self._store(raw_articles)

        except IntegrityError:
            # Откатываем транзакцию при конфликте уникальности.
            await self.repository.session.rollback()
            logger.exception("Failed to store GDELT articles")
            state.last_error = "Failed to store GDELT articles"
            await self.repository.save_fetch_state(state)
            return

        # Обновление завершилось успешно.
        state.last_error = None
        state.last_success_at = utcnow()
        await self.repository.save_fetch_state(state)

        # Удаляем устаревшие новости.
        cutoff = utcnow() - timedelta(days=settings.news_max_age_days)
        await self.repository.delete_old(cutoff)

    async def _store(self, articles: list[GdeltArticle]) -> int:
        valid = [
            article
            for article in articles
            if article.title and is_http_url(article.url)
        ]

        existing_urls = await self.repository.get_urls(
            [article.url for article in valid]
        )

        existing_titles = {
            normalize_title(title)
            for title in await self.repository.get_titles(settings.news_title_window)
        }

        taken_urls = set(existing_urls)
        fresh: list[NewsArticle] = []

        for article in valid:
            if article.url in taken_urls:
                continue

            title_key = normalize_title(article.title)

            if title_key in existing_titles:
                continue

            taken_urls.add(article.url)
            existing_titles.add(title_key)

            fresh.append(
                NewsArticle(
                    url=article.url,
                    title=" ".join(article.title.split()),
                    source=article.domain or urlparse(article.url).netloc,
                    seen_at=article.seen_at,
                    fetched_at=utcnow(),
                )
            )

        if fresh:
            await self.repository.add_articles(fresh)

        return len(fresh)
