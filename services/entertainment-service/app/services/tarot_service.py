import random
from datetime import date
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tarot import TarotReading, TarotReadingCard
from app.repositories.tarot import TarotCardRepository, TarotReadingRepository
from app.utils.tarot import POSITIONS_COUNT, week_start


class TarotService:
    """Создание и получение недельного расклада."""

    def __init__(self, session: AsyncSession):
        self.session = session
        self.cards = TarotCardRepository(session)
        self.readings = TarotReadingRepository(session)

    async def get_or_create_weekly_reading(self, user_id: UUID) -> TarotReading:
        """Расклад текущей недели: повторный запрос возвращает сохранённый."""
        start = week_start(date.today())

        reading = await self.readings.get_for_week(user_id, start)
        if reading is not None:
            return reading

        drawn = await self.cards.get_random(POSITIONS_COUNT)
        if len(drawn) < POSITIONS_COUNT:
            raise RuntimeError("Tarot deck is not loaded")

        cards = [
            TarotReadingCard(
                card_id=card.id,
                position=position,
                is_reversed=random.choice((True, False)),
            )
            for position, card in enumerate(drawn)
        ]

        try:
            reading = await self.readings.create(user_id, start, cards)
            await self.readings.commit()
        except IntegrityError:
            # Параллельный запрос успел создать расклад этой недели:
            # unique(user_id, week_start) не даст дубль, возвращаем существующий.
            await self.readings.rollback()
            existing = await self.readings.get_for_week(user_id, start)
            if existing is None:
                raise
            return existing

        # Перечитываем с подгруженными картами каталога
        created = await self.readings.get_for_week(user_id, start)
        return created or reading
