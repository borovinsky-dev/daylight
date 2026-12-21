from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import Date, DateTime, Index, Integer, SmallInteger, UniqueConstraint, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class DiceRoll(Base):
    """Один бросок кубика: история за день и источник счётчиков."""

    __tablename__ = "dice_rolls"
    __table_args__ = (
        Index("ix_dice_rolls_user_date", "user_id", "local_date"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        # default нужен для SQLite в тестах, server_default - для Postgres.
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )

    # ID пользователя из identity-service (X-User-Id от шлюза).
    user_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    local_date: Mapped[date] = mapped_column(Date, nullable=False)

    value: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class DiceDay(Base):
    """Счётчик бросков за локальные сутки: на нём атомарно проверяется лимит."""

    __tablename__ = "dice_days"
    __table_args__ = (
        UniqueConstraint("user_id", "local_date", name="uq_dice_days_user_date"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )

    user_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    local_date: Mapped[date] = mapped_column(Date, nullable=False)
    used: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
