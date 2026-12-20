"""Загрузка справочника Таро в БД.

По умолчанию карты из static/daylight_tarot_interpretations_en.json
загружаются в таблицу tarot_cards при каждом старте сервиса (app/main.py,
lifespan) идемпотентно (upsert по id). Отдельный запуск нужен, если
хочется вручную перезалить данные:

    python -m app.seed
"""

import asyncio
import json
from pathlib import Path
from typing import Any

from sqlalchemy.dialects.postgresql import insert

from app.db.database import async_session_factory
from app.models.tarot import TarotCard

DATA_FILE = (
    Path(__file__).resolve().parents[2]
    / "static"
    / "daylight_tarot_interpretations_en.json"
)
# Колонки, которые обновляются при повторной загрузке
UPDATABLE_COLUMNS = (
    "name",
    "arcana",
    "suit",
    "meaning",
    "interpretation",
    "tags",
    "image_id",
)


def load_cards(path: Path = DATA_FILE) -> list[dict[str, Any]]:
    """Читает карты из JSON-файла."""
    payload = json.loads(path.read_text(encoding="utf-8"))
    return payload["cards"]


def to_row(card: dict[str, Any]) -> dict[str, Any]:
    """Приводит запись JSON к колонкам таблицы tarot_cards."""
    return {
        "id": card["id"],
        "name": card["name"],
        "arcana": card["arcana"],
        "suit": card.get("suit"),
        "meaning": card["meaning"],
        "interpretation": card["interpretation"],
        "tags": card.get("tags", []),
        "image_id": card["image_id"],
    }


async def seed_tarot_cards() -> int:
    """Загружает карты в БД. Возвращает число обработанных карт."""
    rows = [to_row(card) for card in load_cards()]

    async with async_session_factory() as session:
        statement = insert(TarotCard).values(rows)
        statement = statement.on_conflict_do_update(
            index_elements=[TarotCard.id],
            set_={column: statement.excluded[column] for column in UPDATABLE_COLUMNS},
        )

        await session.execute(statement)
        await session.commit()

    return len(rows)


if __name__ == "__main__":
    count = asyncio.run(seed_tarot_cards())
    print(f"Seeded {count} tarot cards")
