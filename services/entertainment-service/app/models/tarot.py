from datetime import date, datetime
from uuid import UUID

from sqlalchemy import (
    ARRAY,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class TarotCard(Base):
    __tablename__ = "tarot_cards"

    # id карты в колоде, например "ar00" или "cu07" - стабильный ключ
    id: Mapped[str] = mapped_column(String(10), primary_key=True)

    name: Mapped[str] = mapped_column(String(100), nullable=False)

    # major / minor
    arcana: Mapped[str] = mapped_column(String(10), nullable=False)

    # масть: cups / pentacles / swords / wands, у старших арканов NULL
    suit: Mapped[str | None] = mapped_column(String(20), nullable=True)

    # основное значение: короткая формулировка
    meaning: Mapped[str] = mapped_column(Text, nullable=False)

    # готовый текст толкования
    interpretation: Mapped[str] = mapped_column(Text, nullable=False)

    # тематические теги, например ["beginnings", "freedom"]
    tags: Mapped[list[str]] = mapped_column(
        ARRAY(String(50)),
        nullable=False,
        default=list,
    )

    # имя файла изображения, например "ar00.jpg"
    image_id: Mapped[str] = mapped_column(String(50), nullable=False, unique=True)

    reading_cards: Mapped[list["TarotReadingCard"]] = relationship(
        back_populates="card",
    )


class TarotReading(Base):
    """Недельный расклад пользователя: один на календарную неделю."""

    __tablename__ = "tarot_readings"
    __table_args__ = (
        # Один расклад на пользователя в неделю
        UniqueConstraint("user_id", "week_start", name="uq_tarot_readings_user_week"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    # ID пользователя из identity-service (X-User-Id от API Gateway)
    user_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False, index=True)

    # Понедельник недели, к которой относится расклад
    week_start: Mapped[date] = mapped_column(Date, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    cards: Mapped[list["TarotReadingCard"]] = relationship(
        back_populates="reading",
        cascade="all, delete-orphan",
        order_by="TarotReadingCard.position",
    )


class TarotReadingCard(Base):
    """Карта внутри расклада: позиция, положение и состояние открытия."""

    __tablename__ = "tarot_reading_cards"
    __table_args__ = (
        # Одна карта на позицию в раскладе
        UniqueConstraint("reading_id", "position", name="uq_tarot_reading_cards_position"),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    reading_id: Mapped[UUID] = mapped_column(
        ForeignKey("tarot_readings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    card_id: Mapped[str] = mapped_column(ForeignKey("tarot_cards.id"), nullable=False)

    # 0 - начало недели, 1 - середина, 2 - конец
    position: Mapped[int] = mapped_column(Integer, nullable=False)

    # Прямое или перевёрнутое положение (выпадает случайно)
    is_reversed: Mapped[bool] = mapped_column(
        Boolean,
        server_default=text("FALSE"),
        nullable=False,
    )

    # Открыта ли карта пользователем
    is_revealed: Mapped[bool] = mapped_column(
        Boolean,
        server_default=text("FALSE"),
        nullable=False,
    )

    # Когда карта была открыта
    revealed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    reading: Mapped["TarotReading"] = relationship(back_populates="cards")
    card: Mapped["TarotCard"] = relationship(back_populates="reading_cards")
