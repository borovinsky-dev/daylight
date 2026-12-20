from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import Date, DateTime, ForeignKey, String, UniqueConstraint, Uuid, func, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        # В Postgres работает server_default, default нужен для SQLite в тестах.
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )


class Habit(Base):
    __tablename__ = "habits"

    # ID пользователя из identity-service (X-User-Id от шлюза)
    user_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False, index=True)

    name: Mapped[str] = mapped_column(String(60), nullable=False)
    category: Mapped[str | None] = mapped_column(String(20), nullable=True)

    start_date: Mapped[date] = mapped_column(Date, nullable=False)

    # Архивирование вместо удаления: история сохраняется
    archived_at: Mapped[date | None] = mapped_column(Date, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    marks: Mapped[list["HabitMark"]] = relationship(
        back_populates="habit",
        cascade="all, delete-orphan",
        order_by="HabitMark.mark_date",
        # Всегда загружаем вместе с привычкой: async-сессия не умеет ленивую
        # подгрузку (падает с MissingGreenlet при обращении после commit).
        lazy="selectin",
    )


class HabitMark(Base):
    __tablename__ = "habit_marks"
    __table_args__ = (
        UniqueConstraint("habit_id", "mark_date", name="uq_habit_marks_habit_date"),
    )

    habit_id: Mapped[UUID] = mapped_column(
        ForeignKey("habits.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    mark_date: Mapped[date] = mapped_column(Date, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    habit: Mapped[Habit] = relationship(back_populates="marks")
