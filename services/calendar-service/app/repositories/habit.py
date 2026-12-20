from datetime import date
from uuid import UUID

from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.habit import Habit, HabitMark


def active_on(day: date):
    """Условие: привычка активна в день D.

    start_date <= D и (archived_at пусто или D < archived_at).
    """
    return and_(
        Habit.start_date <= day,
        or_(Habit.archived_at.is_(None), day < Habit.archived_at),
    )


class HabitRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get(self, habit_id: UUID, user_id: UUID) -> Habit | None:
        statement = (
            select(Habit)
            .where(Habit.id == habit_id, Habit.user_id == user_id)
            .options(selectinload(Habit.marks))
            # Перечитываем из БД даже если объект уже в сессии:
            # bulk-delete отметок не обновляет загруженную коллекцию.
            .execution_options(populate_existing=True)
        )
        return await self.session.scalar(statement)

    async def get_active(self, user_id: UUID, day: date) -> list[Habit]:
        statement = (
            select(Habit)
            .where(Habit.user_id == user_id, active_on(day))
            .order_by(Habit.created_at, Habit.id)
            .options(selectinload(Habit.marks))
            # Отметки могли измениться bulk-операциями: перечитываем коллекцию
            .execution_options(populate_existing=True)
        )
        result = await self.session.scalars(statement)
        return list(result)

    async def get_all_for_user(self, user_id: UUID) -> list[Habit]:
        statement = (
            select(Habit)
            .where(Habit.user_id == user_id)
            .options(selectinload(Habit.marks))
            .execution_options(populate_existing=True)
        )
        result = await self.session.scalars(statement)
        return list(result)

    async def count_active(self, user_id: UUID, day: date) -> int:
        statement = select(func.count()).select_from(Habit).where(
            Habit.user_id == user_id, active_on(day)
        )
        return await self.session.scalar(statement) or 0

    async def name_exists_active(
        self,
        user_id: UUID,
        name: str,
        day: date,
        exclude_id: UUID | None = None,
    ) -> bool:
        """Одинаковое название среди активных привычек без учёта регистра."""
        statement = select(Habit.id).where(
            Habit.user_id == user_id,
            active_on(day),
            func.lower(Habit.name) == name.strip().lower(),
        )
        if exclude_id is not None:
            statement = statement.where(Habit.id != exclude_id)
        return await self.session.scalar(statement) is not None

    async def add(self, habit: Habit) -> Habit:
        self.session.add(habit)
        await self.session.commit()
        return habit

    async def save(self) -> None:
        await self.session.commit()

    # ── Отметки ───────────────────────────────────────────────────────────

    async def has_mark(self, habit_id: UUID, mark_date: date) -> bool:
        statement = select(HabitMark.id).where(
            HabitMark.habit_id == habit_id,
            HabitMark.mark_date == mark_date,
        )
        return await self.session.scalar(statement) is not None

    async def add_mark(self, habit_id: UUID, mark_date: date) -> None:
        self.session.add(HabitMark(habit_id=habit_id, mark_date=mark_date))
        await self.session.commit()

    async def remove_mark(self, habit_id: UUID, mark_date: date) -> None:
        await self.session.execute(
            delete(HabitMark).where(
                HabitMark.habit_id == habit_id,
                HabitMark.mark_date == mark_date,
            )
        )
        await self.session.commit()
