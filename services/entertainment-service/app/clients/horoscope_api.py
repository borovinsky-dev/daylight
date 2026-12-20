"""HTTP-клиент внешнего API гороскопов (freehoroscopeapi.com)."""

import httpx

from app.core.config import settings
from app.schemas.horoscope import HoroscopeAPIData, HoroscopeAPIResponse, HoroscopePeriod


class HoroscopeAPIClient:
    """Тонкая обёртка над внешним API: запрос + разбор ответа."""

    def __init__(self, base_url: str | None = None, timeout: float = 12.0):
        self.base_url = (base_url or settings.horoscope_api_url).rstrip("/")
        self.timeout = timeout

    async def fetch(self, sign: str, period: HoroscopePeriod) -> HoroscopeAPIData:
        """Запрашивает гороскоп на день/неделю/месяц для знака зодиака.

        Бросает httpx.TimeoutException / HTTPStatusError / RequestError,
        их обрабатывает сервис.
        """
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.get(
                f"{self.base_url}/{period.value}",
                params={"sign": sign},
                headers={"Accept": "application/json"},
            )

            response.raise_for_status()

        return HoroscopeAPIResponse.model_validate(response.json()).data
