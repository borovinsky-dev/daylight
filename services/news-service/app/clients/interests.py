"""HTTP-клиент внутреннего API identity-service (интересы пользователя).

Контракт: GET /internal/users/{user_id}/interests
Заголовок X-Internal-Token - общий секрет между сервисами.
"""

import logging

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


class InterestsClient:
    """Возвращает (интересы, доступность identity-service).

    Недоступность identity-service не должна ломать ленту: новости
    ранжируются без интересов, а ответ честно сообщает об этом флагом.
    """

    def __init__(
        self,
        base_url: str | None = None,
        token: str | None = None,
        timeout: float | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self.base_url = (base_url or settings.identity_service_url).rstrip("/")
        self.token = token or settings.internal_token
        self.timeout = timeout or settings.interests_timeout_seconds
        self.transport = transport

    async def fetch(self, user_id: str) -> tuple[list[str], bool]:
        url = f"{self.base_url}/internal/users/{user_id}/interests"

        try:
            async with httpx.AsyncClient(
                timeout=self.timeout,
                transport=self.transport,
            ) as client:
                response = await client.get(
                    url,
                    headers={"X-Internal-Token": self.token},
                )
        except httpx.HTTPError as exc:
            logger.warning("User interests unavailable: %s", exc)
            return [], False

        if response.status_code != 200:
            logger.warning("User interests returned HTTP %s", response.status_code)
            return [], False

        try:
            payload = response.json()
            interests = [str(item) for item in payload.get("interests") or []]
        except (ValueError, AttributeError) as exc:
            logger.warning("Malformed user interests: %s", exc)
            return [], False

        return interests, True
