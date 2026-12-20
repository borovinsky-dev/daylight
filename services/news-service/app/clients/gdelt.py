"""Клиент GDELT DOC 2.0 API.

Документация: https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/
Ключ не нужен, но действует лимит: примерно один запрос в 5 секунд.

Особенности, которые API демонстрирует регулярно:
- при превышении лимита возвращает HTTP 429;
- ошибку может вернуть обычным текстом вместо JSON даже с кодом 200;
- поле articles в пустом ответе может отсутствовать.
"""

import asyncio
import logging
import time
from datetime import datetime, timezone

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

# seendate GDELT: 20261217T143000Z (UTC)
SEEN_DATE_FORMAT = "%Y%m%dT%H%M%SZ"


class GdeltError(Exception):
    """GDELT недоступен: лимит, текст вместо JSON, таймаут и т.п."""


class GdeltArticle:
    __slots__ = ("url", "title", "domain", "seen_at")

    def __init__(self, url: str, title: str, domain: str, seen_at: datetime):
        self.url = url
        self.title = title
        self.domain = domain
        self.seen_at = seen_at


def parse_seen_date(value: str) -> datetime | None:
    """20261217T143000Z -> datetime в UTC. None, если формат неверен."""
    try:
        return datetime.strptime(value, SEEN_DATE_FORMAT).replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


class GdeltClient:
    def __init__(
        self,
        api_url: str | None = None,
        query: str | None = None,
        timeout: float | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ):
        self.api_url = api_url or settings.gdelt_api_url
        self.query = query or settings.gdelt_query
        self.timeout = timeout or settings.gdelt_timeout_seconds
        self.retry_delay = settings.gdelt_retry_delay_seconds
        self.max_retries = settings.gdelt_max_retries
        self.total_budget = settings.gdelt_total_budget_seconds
        self.user_agent = settings.gdelt_user_agent
        # transport подменяется в тестах
        self.transport = transport

    def params(self) -> dict[str, str | int]:
        return {
            "query": self.query,
            "mode": "artlist",
            "format": "json",
            "maxrecords": settings.gdelt_max_records,
            "timespan": settings.gdelt_timespan,
            "sort": settings.gdelt_sort,
        }

    async def fetch_articles(self) -> list[GdeltArticle]:
        """Запрашивает статьи у GDELT.

        При 429 выдерживает паузу и повторяет (лимит GDELT ~1 запрос / 5 секунд).
        Бросает GdeltError на любой проблеме: таймаут, 429, текст вместо JSON.
        """
        response = None
        deadline = time.monotonic() + self.total_budget

        for attempt in range(self.max_retries + 1):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise GdeltError("GDELT timeout")

            try:
                async with httpx.AsyncClient(
                    # Одна попытка не занимает больше общего бюджета
                    timeout=min(self.timeout, remaining),
                    transport=self.transport,
                    headers={"User-Agent": self.user_agent},
                ) as client:
                    response = await client.get(self.api_url, params=self.params())
            except httpx.TimeoutException as exc:
                raise GdeltError("GDELT timeout") from exc
            except httpx.RequestError as exc:
                raise GdeltError(f"GDELT request failed: {exc}") from exc

            if response.status_code != 429:
                break

            logger.warning(
                "GDELT rate limit (attempt %s): body=%s",
                attempt + 1,
                response.text[:200],
            )

            if attempt < self.max_retries:
                await asyncio.sleep(min(self.retry_delay, deadline - time.monotonic()))

        if response.status_code == 429:
            raise GdeltError("GDELT rate limit (HTTP 429)")

        if response.status_code >= 400:
            raise GdeltError(f"GDELT returned HTTP {response.status_code}")

        # Ошибку GDELT может прислать текстом с кодом 200
        try:
            payload = response.json()
        except ValueError as exc:
            body = response.text.strip()
            logger.warning("GDELT returned non-JSON: %s", body[:200])
            raise GdeltError("GDELT returned a non-JSON response") from exc

        # articles в пустом ответе может отсутствовать
        raw_articles = payload.get("articles") or []

        articles: list[GdeltArticle] = []
        for raw in raw_articles:
            url = (raw.get("url") or "").strip()
            title = " ".join((raw.get("title") or "").split())
            domain = (raw.get("domain") or "").strip()
            seen_at = parse_seen_date(raw.get("seendate") or "")

            if not url or not title or seen_at is None:
                continue

            articles.append(
                GdeltArticle(
                    url=url,
                    title=title,
                    domain=domain,
                    seen_at=seen_at,
                )
            )

        return articles
