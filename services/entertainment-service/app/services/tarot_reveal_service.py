from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tarot import TarotReadingCard
from app.repositories.tarot import TarotReadingCardRepository, TarotReadingRepository
from app.utils.tarot import card_interpretation


class TarotRevealService:
    """Открытие карты и её индивидуальная интерпретация."""

    def __init__(self, session: AsyncSession):
        self.session = session
        self.readings = TarotReadingRepository(session)
        self.reading_cards = TarotReadingCardRepository(session)

    async def reveal(self, reading_id: UUID, position: int) -> TarotReadingCard:
        card = await self.reading_cards.get_by_position(reading_id, position)
        if card is None:
            raise LookupError("Card not found in this reading")

        # Уже открытая карта не меняется: повторный запрос идемпотентен
        if card.is_revealed:
            return card

        card = await self.reading_cards.mark_revealed(
            card,
            datetime.now(timezone.utc),
        )
        await self.session.commit()
        return card

    def interpretation(self, card: TarotReadingCard) -> str:
        return card_interpretation(card.card, card.is_reversed)
