"""Логика кубика: состояние дня и бросок с лимитом."""

from dataclasses import dataclass
from datetime import date, datetime, tzinfo
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dice import DAILY_ROLLS, FACES, UTZ, local_today, resets_at, roll_value, sort_faces
from app.models.dice import DiceRoll
from app.repositories.dice import DiceRepository
from app.schemas.dice import DiceRollOut, DiceStateOut, DropOut, RollOut


@dataclass(frozen=True)
class DiceState:
    """Внутреннее состояние дня: счётчики и последний бросок."""

    local_date: date
    zone: tzinfo
    used: int
    last_roll: DiceRoll | None
    counts: dict[int, int]

    @property
    def remaining(self) -> int:
        return max(DAILY_ROLLS - self.used, 0)


def _roll_out(roll: DiceRoll) -> RollOut:
    face = FACES[roll.value]
    return RollOut(value=roll.value, emoji=face.emoji, rarity=face.rarity, created_at=roll.created_at)


def _state_out(state: DiceState) -> DiceStateOut:
    drops = [
        DropOut(
            value=face.value,
            emoji=face.emoji,
            rarity=face.rarity,
            count=state.counts[face.value],
        )
        for face in sort_faces(set(state.counts))
    ]

    return DiceStateOut(
        date=state.local_date,
        limit=DAILY_ROLLS,
        used=state.used,
        remaining=state.remaining,
        resets_at=resets_at(state.local_date, state.zone).astimezone(UTZ),
        last_roll=_roll_out(state.last_roll) if state.last_roll else None,
        drops=drops,
    )


class DiceService:
    def __init__(self, session: AsyncSession):
        self.repo = DiceRepository(session)

    async def state(self, user_id: UUID, zone: tzinfo, now: datetime | None = None) -> DiceState:
        local_date = local_today(zone, now)

        return DiceState(
            local_date=local_date,
            zone=zone,
            used=await self.repo.used_today(user_id, local_date),
            last_roll=await self.repo.last_roll(user_id, local_date),
            counts=await self.repo.counts_today(user_id, local_date),
        )

    def to_out(self, state: DiceState) -> DiceStateOut:
        return _state_out(state)

    async def roll(
        self,
        user_id: UUID,
        zone: tzinfo,
        now: datetime | None = None,
    ) -> DiceRollOut | None:
        """Бросок с атомарным лимитом.

        Возвращает состояние дня вместе с выпавшей гранью
        или None, если броски на сегодня закончились.
        """
        moment = now or datetime.now(UTZ)
        local_date = local_today(zone, moment)
        value = roll_value()

        roll = await self.repo.consume_roll(
            user_id=user_id,
            local_date=local_date,
            value=value,
            limit=DAILY_ROLLS,
            now=moment,
        )

        if roll is None:
            return None

        state = await self.state(user_id, zone, moment)
        return DiceRollOut(**_state_out(state).model_dump(), roll=_roll_out(roll))
