from datetime import date, timedelta

from app.models.tarot import TarotCard

# Позиции расклада: начало, середина и конец недели.
POSITION_LABELS = ("Beginning", "Middle", "End")
POSITIONS_COUNT = len(POSITION_LABELS)


def week_start(day: date | None = None) -> date:
    """Понедельник недели, к которой относится дата."""
    current = day or date.today()
    return current - timedelta(days=current.weekday())


def card_interpretation(card: TarotCard, is_reversed: bool) -> str:
    """Текст толкования с учётом положения карты."""
    if not is_reversed:
        return card.interpretation

    return (
        f"Reversed. {card.meaning.capitalize()} - the energy of this card is "
        "blocked or turned inward this week. Slow down and look at what feels "
        "stuck before pushing forward."
    )


def build_analysis(cards: list[tuple[TarotCard, bool]]) -> str:
    """Общий вывод по трём открытым картам."""
    names = ", ".join(
        f"{card.name}{' (reversed)' if is_reversed else ''}"
        for card, is_reversed in cards
    )
    parts = [f"Your week in three cards: {names}."]

    shared = set(cards[0][0].tags)
    for card, _ in cards[1:]:
        shared &= set(card.tags)
    if shared:
        parts.append(f"The common theme is {', '.join(sorted(shared))}.")

    parts.append(
        "Start with what the first card names, keep the middle card in mind "
        "as you move through the week, and let the last card set the tone for "
        "how it ends."
    )
    return " ".join(parts)
