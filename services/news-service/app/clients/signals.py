"""HTTP-клиент внутреннего API calendar-service (сигналы привычек).

Контракт: GET /internal/users/{user_id}/signals?days=N
Заголовок X-Internal-Token - общий секрет между сервисами.
"""

import logging
from dataclasses import dataclass, field

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


@dataclass
class CategorySignal:
    category: str
    marks: int
    habits: list[str] = field(default_factory=list)


class SignalsClient:
    """Возвращает сигналы по категориям или пустой список при недоступности.

    Недоступность calendar-service не должна ломать ленту: новости
    просто ранжируются без учёта привычек.
    """

    def __init__(
        self,
        base_url: str | None = None,
        token: str | None = None,
        timeout: float | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self.base_url = (base_url or settings.calendar_service_url).rstrip("/")
        self.token = token or settings.internal_token
        self.timeout = timeout or settings.signals_timeout_seconds
        self.transport = transport

    async def fetch(self, user_id: str, days: int) -> list[CategorySignal]:
        url = f"{self.base_url}/internal/users/{user_id}/signals"

        try:
            async with httpx.AsyncClient(
                timeout=self.timeout,
                transport=self.transport,
            ) as client:
                response = await client.get(
                    url,
                    params={"days": days},
                    headers={"X-Internal-Token": self.token},
                )
        except httpx.HTTPError as exc:
            logger.warning("Habit signals unavailable: %s", exc)
            return []

        if response.status_code != 200:
            logger.warning("Habit signals returned HTTP %s", response.status_code)
            return []

        try:
            payload = response.json()
            return [
                CategorySignal(
                    category=item["category"],
                    marks=int(item["marks"]),
                    habits=list(item.get("habits") or []),
                )
                for item in payload.get("categories") or []
            ]
        except (ValueError, KeyError, TypeError) as exc:
            logger.warning("Malformed habit signals: %s", exc)
            return []
