from datetime import datetime
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.news import NewsArticle, NewsFeedback, NewsFetchState


class NewsRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    # ── Статьи ─────────────────────────────────────────────────────────────

    async def list_recent(self, limit: int) -> list[NewsArticle]:
        statement = (
            select(NewsArticle)
            .order_by(NewsArticle.seen_at.desc())
            .limit(limit)
        )
        result = await self.session.scalars(statement)
        return list(result)

    async def get_urls(self, urls: list[str]) -> set[str]:
        if not urls:
            return set()

        statement = select(NewsArticle.url).where(NewsArticle.url.in_(urls))
        result = await self.session.scalars(statement)
        return set(result)

    async def get_titles(self, limit: int | None = None) -> list[str]:
        """Названия для сравнения дублей без учёта регистра.

        С limit читаем только свежие статьи: кэш живёт несколько дней,
        и старый заголовок за пределами окна уже не актуален.
        """
        statement = select(NewsArticle.title).order_by(NewsArticle.seen_at.desc())
        if limit is not None:
            statement = statement.limit(limit)

        result = await self.session.scalars(statement)
        return list(result)

    async def add_articles(self, articles: list[NewsArticle]) -> int:
        self.session.add_all(articles)
        await self.session.commit()
        return len(articles)

    async def delete_old(self, older_than: datetime) -> int:
        statement = delete(NewsArticle).where(NewsArticle.seen_at < older_than)
        result = await self.session.execute(statement)
        await self.session.commit()
        return result.rowcount or 0

    # ── Состояние обновления ────────────────────────────────────────────────

    async def get_fetch_state(self) -> NewsFetchState:
        statement = select(NewsFetchState).limit(1)
        row = await self.session.scalar(statement)

        if row is not None:
            return row

        row = NewsFetchState()
        self.session.add(row)
        await self.session.commit()
        await self.session.refresh(row)
        return row

    async def save_fetch_state(self, state: NewsFetchState) -> None:
        await self.session.commit()

    # ── Статьи по id ────────────────────────────────────────────────────────

    async def get_by_id(self, article_id: int) -> NewsArticle | None:
        return await self.session.get(NewsArticle, article_id)

    # ── Голоса ─────────────────────────────────────────────────────────────

    async def get_votes(
        self,
        user_id: UUID,
        urls: list[str] | None = None,
    ) -> list[NewsFeedback]:
        """Голоса пользователя одним запросом (для пачки URL, не по статье)."""
        statement = select(NewsFeedback).where(NewsFeedback.user_id == user_id)
        if urls is not None:
            if not urls:
                return []
            statement = statement.where(NewsFeedback.article_url.in_(urls))

        result = await self.session.scalars(statement)
        return list(result)

    async def upsert_vote(
        self,
        user_id: UUID,
        article_url: str,
        article_title: str,
        source: str,
        category: str | None,
        vote: str,
    ) -> NewsFeedback:
        """Идемпотентный upsert: повтор меняет голос, а не создаёт дубль."""
        existing = await self.session.scalar(
            select(NewsFeedback).where(
                NewsFeedback.user_id == user_id,
                NewsFeedback.article_url == article_url,
            )
        )

        if existing is not None:
            # updated_at обновит onupdate=func.now() при flush.
            existing.vote = vote
            existing.article_title = article_title
            existing.source = source
            existing.category = category
            await self.session.commit()
            return existing

        feedback = NewsFeedback(
            user_id=user_id,
            article_url=article_url,
            article_title=article_title,
            source=source,
            category=category,
            vote=vote,
        )
        self.session.add(feedback)
        await self.session.commit()
        await self.session.refresh(feedback)
        return feedback

    async def delete_vote(self, user_id: UUID, article_url: str) -> bool:
        """Идемпотентная отмена: True, если голос был."""
        statement = delete(NewsFeedback).where(
            NewsFeedback.user_id == user_id,
            NewsFeedback.article_url == article_url,
        )
        result = await self.session.execute(statement)
        await self.session.commit()
        return bool(result.rowcount)
