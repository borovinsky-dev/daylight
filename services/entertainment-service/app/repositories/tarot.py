from datetime import date, datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.tarot import TarotCard, TarotReading, TarotReadingCard


class TarotCardRepository:
    """Доступ к справочнику карт."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_random(self, count: int) -> list[TarotCard]:
        """Случайные уникальные карты из каталога."""
        statement = (
            select(TarotCard)
            .order_by(func.random())
            .limit(count)
        )
        result = await self.session.scalars(statement)
        return list(result)


class TarotReadingRepository:
    """Недельные расклады пользователя."""

    def __init__(self, session: AsyncSession):
        self.session = session

    def _with_cards(self, statement):
        # Карты и сами картинки каталога нужны почти всегда
        return statement.options(
            selectinload(TarotReading.cards).selectinload(TarotReadingCard.card)
        )

    async def get_for_week(self, user_id: UUID, week_start: date) -> TarotReading | None:
        statement = self._with_cards(
            select(TarotReading).where(
                TarotReading.user_id == user_id,
                TarotReading.week_start == week_start,
            )
        )
        return await self.session.scalar(statement)

    async def create(
        self,
        user_id: UUID,
        week_start: date,
        cards: list[TarotReadingCard],
    ) -> TarotReading:
        reading = TarotReading(
            user_id=user_id,
            week_start=week_start,
            cards=cards,
        )
        self.session.add(reading)
        await self.session.flush()
        return reading

    async def commit(self) -> None:
        await self.session.commit()

    async def rollback(self) -> None:
        await self.session.rollback()


class TarotReadingCardRepository:
    """Карты внутри расклада: состояние и время открытия."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_position(
        self,
        reading_id: UUID,
        position: int,
    ) -> TarotReadingCard | None:
        statement = (
            select(TarotReadingCard)
            .where(
                TarotReadingCard.reading_id == reading_id,
                TarotReadingCard.position == position,
            )
            .options(selectinload(TarotReadingCard.card))
        )
        return await self.session.scalar(statement)

    async def mark_revealed(
        self,
        card: TarotReadingCard,
        revealed_at: datetime,
    ) -> TarotReadingCard:
        card.is_revealed = True
        card.revealed_at = revealed_at
        await self.session.flush()
        return card
