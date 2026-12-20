from fastapi import APIRouter, HTTPException, status

from app.api.dependencies import CurrentUserIdDep, SessionDep
from app.schemas.tarot import ReadingCardOut, ReadingOut, RevealIn, TarotCardOut
from app.services.tarot_analysis_service import TarotAnalysisService
from app.services.tarot_reveal_service import TarotRevealService
from app.services.tarot_service import TarotService
from app.utils.tarot import card_interpretation

router = APIRouter(prefix="/tarot", tags=["Tarot"])


def to_reading_out(reading, analysis: str | None = None) -> ReadingOut:
    """Собирает ответ API: закрытые карты не раскрывают себя."""
    cards = [
        ReadingCardOut(
            position=card.position,
            is_revealed=card.is_revealed,
            revealed_at=card.revealed_at,
            is_reversed=card.is_reversed if card.is_revealed else None,
            card=TarotCardOut.model_validate(card.card) if card.is_revealed else None,
            interpretation=(
                card_interpretation(card.card, card.is_reversed)
                if card.is_revealed
                else None
            ),
        )
        for card in sorted(reading.cards, key=lambda item: item.position)
    ]

    return ReadingOut(
        id=reading.id,
        week_start=reading.week_start,
        created_at=reading.created_at,
        cards=cards,
        analysis=analysis,
    )


@router.get("/reading", response_model=ReadingOut)
async def get_weekly_reading(
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """Расклад текущей недели: создаётся при первом запросе, дальше возвращается сохранённый."""
    reading = await TarotService(session).get_or_create_weekly_reading(user_id)
    analysis = TarotAnalysisService().analysis(reading)
    return to_reading_out(reading, analysis)


@router.post("/reading/reveal", response_model=ReadingOut)
async def reveal_card(
    data: RevealIn,
    session: SessionDep,
    user_id: CurrentUserIdDep,
):
    """Открывает одну карту расклада текущей недели."""
    service = TarotService(session)
    reading = await service.get_or_create_weekly_reading(user_id)

    try:
        await TarotRevealService(session).reveal(reading.id, data.position)
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    # Перечитываем расклад с обновлённым состоянием карт
    reading = await service.get_or_create_weekly_reading(user_id)
    analysis = TarotAnalysisService().analysis(reading)
    return to_reading_out(reading, analysis)
