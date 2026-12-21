from typing import Annotated

from fastapi import APIRouter, Header, Response
from fastapi.responses import JSONResponse

from app.api.dependencies import CurrentUserIdDep, SessionDep
from app.core.dice import UTZ, local_today, resets_at, resolve_timezone
from app.schemas.dice import DiceRollOut, DiceStateOut
from app.services.dice_service import DiceService

router = APIRouter(prefix="/dice", tags=["Dice"])

# IANA-часовой пояс пользователя; при отсутствии или ошибке считаем сутки по UTC.
TimezoneHeader = Annotated[str | None, Header(alias="X-Timezone")]


@router.get("/today", response_model=DiceStateOut)
async def get_today(
    session: SessionDep,
    user_id: CurrentUserIdDep,
    x_timezone: TimezoneHeader = None,
):
    """Состояние кубика на локальные сутки пользователя."""
    zone = resolve_timezone(x_timezone)
    service = DiceService(session)
    return service.to_out(await service.state(user_id, zone))


@router.post("/roll", response_model=DiceRollOut, responses={429: {"description": "Лимит бросков исчерпан"}})
async def roll(
    session: SessionDep,
    user_id: CurrentUserIdDep,
    x_timezone: TimezoneHeader = None,
) -> DiceRollOut | Response:
    """Бросок кубика. При исчерпанном лимите - 429 с остатком до сброса."""
    zone = resolve_timezone(x_timezone)

    result = await DiceService(session).roll(user_id, zone)

    if result is None:
        reset = resets_at(local_today(zone), zone).astimezone(UTZ)
        return JSONResponse(
            status_code=429,
            content={"detail": "No rolls left today", "resets_at": reset.isoformat()},
        )

    return result
