from fastapi import APIRouter, HTTPException, Query

from app.api.dependencies import SessionDep
from app.schemas.horoscope import HoroscopePeriod, HoroscopeResponse
from app.services.horoscope import HoroscopeService

router = APIRouter(prefix="/horoscope", tags=["Horoscope"])


async def _get_horoscope(
    session: SessionDep,
    sign: str,
    period: HoroscopePeriod,
):
    try:
        return await HoroscopeService(session).get_horoscope(sign, period)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/daily", response_model=HoroscopeResponse)
async def get_daily_horoscope(
    session: SessionDep,
    sign: str = Query(..., description="Zodiac sign, e.g. leo"),
):
    """Прогноз на сегодня для знака. Результат кэшируется на день."""
    return await _get_horoscope(session, sign, HoroscopePeriod.DAILY)


@router.get("/weekly", response_model=HoroscopeResponse)
async def get_weekly_horoscope(
    session: SessionDep,
    sign: str = Query(..., description="Zodiac sign, e.g. leo"),
):
    """Прогноз на неделю. Кэшируется на календарную неделю."""
    return await _get_horoscope(session, sign, HoroscopePeriod.WEEKLY)


@router.get("/monthly", response_model=HoroscopeResponse)
async def get_monthly_horoscope(
    session: SessionDep,
    sign: str = Query(..., description="Zodiac sign, e.g. leo"),
):
    """Прогноз на месяц. Кэшируется на календарный месяц."""
    return await _get_horoscope(session, sign, HoroscopePeriod.MONTHLY)
