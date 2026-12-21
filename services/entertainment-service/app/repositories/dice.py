"""Репозиторий кубика: броски дня и атомарный счётчик лимита."""

from datetime import date, datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.dice import DiceDay, DiceRoll


class DiceRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def used_today(self, user_id: UUID, local_date: date) -> int:
        statement = select(DiceDay.used).where(
            DiceDay.user_id == user_id,
            DiceDay.local_date == local_date,
        )
        return await self.session.scalar(statement) or 0

    async def consume_roll(
        self,
        user_id: UUID,
        local_date: date,
        value: int,
        limit: int,
        now: datetime,
    ) -> DiceRoll | None:
        """Атомарно занимает один бросок из лимита и пишет его в историю.

        Счётчик увеличивается одним upsert-запросом с условием used < limit:
        параллельные запросы не смогут превысить лимит, а проигравший
        получит None (лимит исчерпан).
        """
        dialect = self.session.bind.dialect.name if self.session.bind else ""
        insert = sqlite_insert if dialect == "sqlite" else pg_insert

        upsert = (
            insert(DiceDay)
            .values(user_id=user_id, local_date=local_date, used=1)
            .on_conflict_do_update(
                index_elements=[DiceDay.user_id, DiceDay.local_date],
                set_={"used": DiceDay.used + 1},
                where=DiceDay.used < limit,
            )
            .returning(DiceDay.used)
        )

        if await self.session.scalar(upsert) is None:
            # Условие used < limit не выполнилось: строка не обновилась.
            await self.session.rollback()
            return None

        roll = DiceRoll(
            user_id=user_id,
            local_date=local_date,
            value=value,
            created_at=now,
        )
        self.session.add(roll)
        await self.session.commit()
        await self.session.refresh(roll)
        return roll

    async def last_roll(self, user_id: UUID, local_date: date) -> DiceRoll | None:
        statement = (
            select(DiceRoll)
            .where(DiceRoll.user_id == user_id, DiceRoll.local_date == local_date)
            .order_by(DiceRoll.created_at.desc(), DiceRoll.id.desc())
            .limit(1)
        )
        return await self.session.scalar(statement)

    async def counts_today(self, user_id: UUID, local_date: date) -> dict[int, int]:
        statement = (
            select(DiceRoll.value, func.count())
            .where(DiceRoll.user_id == user_id, DiceRoll.local_date == local_date)
            .group_by(DiceRoll.value)
        )
        rows = await self.session.execute(statement)
        return {value: count for value, count in rows}
