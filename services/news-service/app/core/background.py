"""Фоновое обновление ленты новостей.

Цикл живёт всё время работы сервиса: при старте сразу пробует обновить
кэш, затем спит news_refresh_interval_seconds. Пользовательские запросы
никогда не ждут GDELT - они читают только то, что уже лежит в БД.
"""

import asyncio
import logging
from contextlib import suppress

from app.core.config import settings
from app.db.database import async_session_factory
from app.services.news_service import NewsService

logger = logging.getLogger(__name__)


async def refresh_once() -> bool:
    """Одна проверка и, если пора, попытка обновления. Нужна тестам."""
    async with async_session_factory() as session:
        return await NewsService(session).refresh_if_due()


async def refresh_loop() -> None:
    while True:
        try:
            await refresh_once()
        except Exception:
            # Ошибка обновления не должна останавливать цикл.
            logger.exception("Background news refresh failed")

        await asyncio.sleep(settings.news_refresh_interval_seconds)


def start_refresh_task() -> asyncio.Task | None:
    """Запускает цикл, если он включён в настройках."""
    if not settings.news_background_refresh:
        return None

    task = asyncio.create_task(refresh_loop())
    logger.info(
        "Background news refresh started (every %ss)",
        settings.news_refresh_interval_seconds,
    )
    return task


async def stop_refresh_task(task: asyncio.Task | None) -> None:
    if task is None:
        return

    task.cancel()
    with suppress(asyncio.CancelledError):
        await task
