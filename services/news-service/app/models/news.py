from datetime import datetime
from uuid import UUID

from sqlalchemy import DateTime, String, Text, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class NewsArticle(Base):
    """Статья из GDELT: храним только заголовок, ссылку, источник и даты."""

    __tablename__ = "news_articles"

    url: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)

    # source = domain из GDELT, например example.com
    source: Mapped[str] = mapped_column(String(255), nullable=False)

    # Когда GDELT увидел статью (seendate -> UTC)
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    # Когда мы сами её получили
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class NewsFetchState(Base):
    """Состояние обновления ленты: одна строка на весь сервис."""

    __tablename__ = "news_fetch_state"

    last_attempt_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    last_success_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)


class NewsFeedback(Base):
    """Голос пользователя по статье: «интересно» или «не интересно».

    Храним по URL со снимком заголовка, источника и категории: статьи
    чистятся через несколько дней, а выученные предпочтения должны
    переживать очистку (поэтому не FK на news_articles).
    """

    __tablename__ = "news_feedback"
    __table_args__ = (
        UniqueConstraint("user_id", "article_url", name="uq_news_feedback_user_url"),
    )

    # ID пользователя из identity-service (X-User-Id от API Gateway)
    user_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False, index=True)

    article_url: Mapped[str] = mapped_column(Text, nullable=False)

    # Снимки на момент голосования
    article_title: Mapped[str] = mapped_column(Text, nullable=False)
    source: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str | None] = mapped_column(String(50), nullable=True)

    # interesting | not_interesting
    vote: Mapped[str] = mapped_column(String(20), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
