"""Репозиторий гороскопов: кэш в PostgreSQL."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.horoscope import Horoscope


class HoroscopeRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_cached(
        self,
        sign: str,
        period: str,
        cache_key: str,
    ) -> Horoscope | None:
        statement = select(Horoscope).where(
            Horoscope.sign == sign,
            Horoscope.period == period,
            Horoscope.cache_key == cache_key,
        )
        return await self.session.scalar(statement)

    async def save(
        self,
        sign: str,
        period: str,
        cache_key: str,
        date: str,
        horoscope: str,
    ) -> Horoscope:
        entry = Horoscope(
            sign=sign,
            period=period,
            cache_key=cache_key,
            date=date,
            horoscope=horoscope,
        )
        self.session.add(entry)
        await self.session.commit()
        await self.session.refresh(entry)
        return entry
