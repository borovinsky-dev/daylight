"""Правила привычек: активность по дням, серии, лимиты."""

from datetime import date, timedelta
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.categories import HABIT_CATEGORIES
from app.models.habit import Habit
from app.repositories.habit import HabitRepository
from app.schemas.habit import (
    CategorySignal,
    DaySummary,
    HabitOut,
    HistoryDay,
    HistoryOut,
    UserSignalsOut,
)

MAX_ACTIVE_HABITS = 20
MAX_HISTORY_DAYS = 62
MAX_SIGNAL_DAYS = 30


class HabitError(Exception):
    """Правило нарушено: превращается в 409 на уровне API."""

    def __init__(self, message: str, status_code: int = 409):
        super().__init__(message)
        self.status_code = status_code


def habit_is_active(habit: Habit, day: date) -> bool:
    return habit.start_date <= day and (
        habit.archived_at is None or day < habit.archived_at
    )


def is_future(day: date, today_utc: date) -> bool:
    """Будущим считаем день после (UTC-дата сервера + 1 день):

    у пользователя локальный день может опережать UTC.
    """
    return day > today_utc + timedelta(days=1)


def compute_streak(marks: set[date], day: date) -> int:
    """Дней подряд, заканчивая выбранным.

    Если выбранный день ещё не отмечен, серия считается с предыдущего,
    чтобы неотмеченный сегодняшний день не обнулял счёт.
    """
    cursor = day if day in marks else day - timedelta(days=1)
    count = 0
    while cursor in marks:
        count += 1
        cursor -= timedelta(days=1)
    return count


class HabitService:
    def __init__(self, session: AsyncSession):
        self.repository = HabitRepository(session)

    # ── Сборка ответов ────────────────────────────────────────────────────

    @staticmethod
    def _week(marks: set[date], day: date) -> list[bool]:
        return [day - timedelta(days=offset) in marks for offset in range(6, -1, -1)]

    def to_out(self, habit: Habit, day: date) -> HabitOut:
        marks = {mark.mark_date for mark in habit.marks}
        return HabitOut(
            id=habit.id,
            name=habit.name,
            category=habit.category,
            done=day in marks,
            streak=compute_streak(marks, day),
            week=self._week(marks, day),
        )

    async def summary(self, habits: list[Habit], day: date) -> DaySummary:
        done = sum(1 for habit in habits if any(m.mark_date == day for m in habit.marks))
        return DaySummary(date=day, done=done, total=len(habits))

    # ── Публичные операции ────────────────────────────────────────────────

    async def list_for_day(self, user_id: UUID, day: date) -> list[HabitOut]:
        habits = await self.repository.get_active(user_id, day)
        return [self.to_out(habit, day) for habit in habits]

    async def create(
        self,
        user_id: UUID,
        name: str,
        category: str | None,
        start_date: date,
        today_utc: date,
    ) -> Habit:
        name = " ".join(name.split())

        if is_future(start_date, today_utc):
            raise HabitError("start_date must not be in the future")

        if await self.repository.count_active(user_id, start_date) >= MAX_ACTIVE_HABITS:
            raise HabitError(f"At most {MAX_ACTIVE_HABITS} active habits allowed")

        if await self.repository.name_exists_active(user_id, name, start_date):
            raise HabitError("A habit with this name already exists")

        return await self.repository.add(
            Habit(
                user_id=user_id,
                name=name,
                category=category,
                start_date=start_date,
                # Отметок у новой привычки нет: пустая загруженная коллекция
                # избавляет to_out от ленивой подгрузки после commit
                # (в async-сессии она падает с MissingGreenlet -> 500).
                marks=[],
            )
        )

    async def get_owned(self, habit_id: UUID, user_id: UUID) -> Habit:
        """Чужая привычка неотличима от несуществующей: 404, не 403."""
        habit = await self.repository.get(habit_id, user_id)
        if habit is None:
            raise HabitError("Habit not found", status_code=404)
        return habit

    async def update(
        self,
        habit: Habit,
        today_utc: date,
        name: str | None,
        category: str | None,
        category_provided: bool = False,
    ) -> Habit:
        day = today_utc

        if name is not None:
            name = " ".join(name.split())
            if habit_is_active(habit, day) and await self.repository.name_exists_active(
                habit.user_id, name, day, exclude_id=habit.id
            ):
                raise HabitError("A habit with this name already exists")
            habit.name = name

        # category_provided отличает «не передано» от «очистить» (null).
        if category_provided:
            if category is not None and category not in HABIT_CATEGORIES:
                raise HabitError("Unknown category")
            habit.category = category

        await self.repository.save()
        # После commit коллекция отметок не загружена (async без lazy load):
        # перечитываем привычку с отметками.
        return await self.repository.get(habit.id, habit.user_id) or habit

    async def archive(self, habit: Habit, day: date) -> Habit:
        # Архивирование с более позднего дня не «возвращает» прошедшие дни:
        # берём самую раннюю дату архива.
        if habit.archived_at is None or day < habit.archived_at:
            habit.archived_at = day
            await self.repository.save()
            habit = await self.repository.get(habit.id, habit.user_id) or habit
        return habit

    async def set_mark(
        self,
        habit: Habit,
        day: date,
        today_utc: date,
        marked: bool,
    ) -> Habit:
        if not habit_is_active(habit, day):
            raise HabitError("Habit is not active on this day")

        if is_future(day, today_utc):
            raise HabitError("Cannot mark a future day")

        # Операция идемпотентна: повторная постановка/снятие без ошибки
        if marked:
            if not await self.repository.has_mark(habit.id, day):
                await self.repository.add_mark(habit.id, day)
        else:
            await self.repository.remove_mark(habit.id, day)

        refreshed = await self.repository.get(habit.id, habit.user_id)
        return refreshed or habit

    async def mark_result(self, habit: Habit, day: date) -> tuple[HabitOut, DaySummary]:
        habits = await self.repository.get_active(habit.user_id, day)
        return self.to_out(habit, day), await self.summary(habits, day)

    async def history(self, user_id: UUID, start: date, end: date) -> HistoryOut:
        if end < start:
            raise HabitError("'to' must not be earlier than 'from'")

        if (end - start).days + 1 > MAX_HISTORY_DAYS:
            raise HabitError(f"Range must be at most {MAX_HISTORY_DAYS} days")

        habits = await self.repository.get_all_for_user(user_id)

        marks_by_day: dict[date, set[UUID]] = {}
        for habit in habits:
            for mark in habit.marks:
                if start <= mark.mark_date <= end:
                    marks_by_day.setdefault(mark.mark_date, set()).add(habit.id)

        days: list[HistoryDay] = []
        day = start
        while day <= end:
            active = [habit for habit in habits if habit_is_active(habit, day)]
            done_marks = marks_by_day.get(day, set())
            days.append(
                HistoryDay(
                    date=day,
                    done=sum(1 for habit in active if habit.id in done_marks),
                    total=len(active),
                )
            )
            day += timedelta(days=1)

        return HistoryOut(days=days)

    async def user_signals(self, user_id: UUID, days: int) -> UserSignalsOut:
        """Сводка для внутреннего API (например, лента новостей)."""
        end = date.today()
        start = end - timedelta(days=days - 1)
        period = {start + timedelta(days=offset) for offset in range(days)}

        habits = await self.repository.get_all_for_user(user_id)

        by_category: dict[str, CategorySignal] = {}
        for habit in habits:
            if not habit.category:
                continue

            # Активные дни периода: marks вне их не считаются.
            active_days = {day for day in period if habit_is_active(habit, day)}
            marks = [mark.mark_date for mark in habit.marks if mark.mark_date in active_days]

            if not marks:
                continue

            signal = by_category.setdefault(
                habit.category,
                CategorySignal(category=habit.category, marks=0, habits=[]),
            )
            signal.marks += len(marks)
            signal.habits.append(habit.name)

        return UserSignalsOut(
            user_id=user_id,
            days=days,
            categories=sorted(by_category.values(), key=lambda item: item.category),
        )
