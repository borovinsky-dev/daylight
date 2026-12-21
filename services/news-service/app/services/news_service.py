"""Новости: кэш в БД, GDELT, защита от параллельных запросов."""

import asyncio
import logging
from datetime import datetime, timedelta, timezone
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
from app.schemas.news import NewsItemOut, NewsListOut
from app.services.personalization import (
    SignalsCache,
    article_category,
    build_snapshot,
    rank_articles,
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
