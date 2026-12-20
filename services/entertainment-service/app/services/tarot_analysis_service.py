from app.models.tarot import TarotReading
from app.utils.tarot import POSITIONS_COUNT, build_analysis


class TarotAnalysisService:
    """Общий вывод по раскладу, когда открыты все три карты."""

    def analysis(self, reading: TarotReading) -> str | None:
        cards = sorted(reading.cards, key=lambda item: item.position)

        if len(cards) != POSITIONS_COUNT:
            return None

        # Анализ имеет смысл только когда все карты открыты
        if any(not card.is_revealed for card in cards):
            return None

        return build_analysis([(card.card, card.is_reversed) for card in cards])
