"""Бизнес-логика гороскопов: кэш в БД + внешний API + локальный fallback."""

from datetime import date, timedelta

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.clients.horoscope_api import HoroscopeAPIClient
from app.models.horoscope import Horoscope
from app.repositories.horoscope import HoroscopeRepository
from app.schemas.horoscope import HoroscopePeriod, HoroscopeResponse

ZODIAC_SIGNS = {
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
}

# Локальные тексты на случай, если внешний API недоступен:
# по три варианта на каждый знак, выбор детерминированный.
FALLBACK_TEXTS: dict[str, list[str]] = {
    "aries": [
        "Take the initiative today, but finish what you start.",
        "Your energy is contagious: point it at one clear goal.",
        "A short pause before acting will save you effort later.",
    ],
    "taurus": [
        "Routine pays off more than it seems today.",
        "Invest in something that will stay with you for long.",
        "Start with the simplest step and the rest follows.",
    ],
    "gemini": [
        "Conversations bring ideas today: do not skip the discussion.",
        "Many thoughts at once: pick one and take it to the finish.",
        "Ease in communication will settle yesterday's argument.",
    ],
    "cancer": [
        "Trust your intuition: today it is sharper than calculations.",
        "Give yourself time for silence, it will bring clarity back.",
        "Empathy is a strong tool: listen to someone, it comes back.",
    ],
    "leo": [
        "Show your work: someone is waiting to appreciate it.",
        "Warmth gets you further than pressure today.",
        "A small creative risk will lift your mood.",
    ],
    "virgo": [
        "Order around you brings order inside: tidy one small thing.",
        "Details matter, but do not lose the goal behind them.",
        "A careful check now saves a fix tomorrow.",
    ],
    "libra": [
        "Balance comes from one honest decision, not from waiting.",
        "Someone needs your fair word today.",
        "Choose the option that feels lighter, not the one that impresses.",
    ],
    "scorpio": [
        "What you have avoided is worth a calm, direct look today.",
        "Depth beats speed: one topic, fully.",
        "Trust the process: some things resolve without your push.",
    ],
    "sagittarius": [
        "A new perspective is one question away.",
        "Move, even a short walk will restructure your thoughts.",
        "Say yes to one small adventure today.",
    ],
    "capricorn": [
        "A steady step today beats a perfect plan.",
        "You are allowed to rest without earning it first.",
        "Delegate one thing: structure works better than solo effort.",
    ],
    "aquarius": [
        "An unusual idea is worth writing down today.",
        "Talk to someone outside your circle, it brings fresh air.",
        "Change one habit slightly: small experiments stick.",
    ],
    "pisces": [
        "Feelings are data today: read them, do not act on them yet.",
        "Art or music will restore more than an extra hour of work.",
        "Be kind to yourself the way you are kind to others.",
    ],
}


def _pick(items: list[str], seed: str) -> str:
    """Детерминированный выбор из списка по строке-сиду."""
    index = sum(ord(ch) for ch in seed) % len(items)
    return items[index]


class HoroscopeService:
    def __init__(self, session: AsyncSession, client: HoroscopeAPIClient | None = None):
        self.repository = HoroscopeRepository(session)
        self.client = client or HoroscopeAPIClient()

    @staticmethod
    def _cache_key(period: HoroscopePeriod, today: date | None = None) -> str:
        """Ключ периода: день, неделя (с понедельника) или месяц."""
        current = today or date.today()

        if period == HoroscopePeriod.MONTHLY:
            return current.strftime("%Y-%m")

        if period == HoroscopePeriod.WEEKLY:
            monday = current - timedelta(days=current.weekday())
            return monday.isoformat()

        return current.isoformat()

    @staticmethod
    def _fallback(sign: str, period: HoroscopePeriod, cache_key: str) -> HoroscopeResponse:
        """Локальный прогноз, если внешний API недоступен."""
        return HoroscopeResponse(
            sign=sign,
            period=period,
            date=cache_key,
            horoscope=_pick(FALLBACK_TEXTS[sign], f"{sign}-{period.value}-{cache_key}"),
            fallback=True,
        )

    async def get_horoscope(
        self,
        sign: str,
        period: HoroscopePeriod,
    ) -> HoroscopeResponse:
        sign = sign.lower().strip()

        if sign not in ZODIAC_SIGNS:
            raise ValueError(
                f"Invalid zodiac sign: {sign!r}. Expected one of: {', '.join(sorted(ZODIAC_SIGNS))}"
            )

        cache_key = self._cache_key(period)

        # 1. Кэш в БД: один прогноз на знак и период в пределах дня/недели/месяца
        cached: Horoscope | None = await self.repository.get_cached(
            sign,
            period.value,
            cache_key,
        )
        if cached is not None:
            return HoroscopeResponse.model_validate(cached)

        # 2. Внешний API
        try:
            api_data = await self.client.fetch(sign, period)
        except (httpx.TimeoutException, httpx.HTTPStatusError, httpx.RequestError):
            # 3. Fallback: фронт всегда получает текст, а не ошибку
            return self._fallback(sign, period, cache_key)

        # Сохраняем в кэш и отдаём
        saved = await self.repository.save(
            sign=sign,
            period=period.value,
            cache_key=cache_key,
            date=api_data.date,
            horoscope=api_data.horoscope,
        )
        return HoroscopeResponse.model_validate(saved)
