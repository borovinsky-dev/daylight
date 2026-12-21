"""Правила кубика: грани, редкость, веса и локальные сутки пользователя.

Все константы собраны здесь: изменить лимит или шансы можно в одном месте.
"""

import random
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

# Бросков в сутки на пользователя.
DAILY_ROLLS = 20

UTZ = timezone.utc


@dataclass(frozen=True)
class Face:
    value: int
    emoji: str
    rarity: str
    weight: int


# Порядок в кортеже повторяет значение грани (1..6).
FACES: dict[int, Face] = {
    face.value: face
    for face in (
        Face(1, "🌱", "Common", 30),
        Face(2, "🍀", "Common", 26),
        Face(3, "🔥", "Uncommon", 20),
        Face(4, "💎", "Rare", 13),
        Face(5, "⭐", "Epic", 8),
        Face(6, "👑", "Legendary", 3),
    )
}

# Редкость от самой редкой к самой частой: порядок для ответа и топбара.
RARITY_ORDER = ("Legendary", "Epic", "Rare", "Uncommon", "Common")

VALUES = tuple(FACES)
WEIGHTS = tuple(FACES[value].weight for value in VALUES)

# SystemRandom: криптостойкий ГПСЧ из ОС, не зависит от зерна.
_RNG = random.SystemRandom()


def roll_value() -> int:
    """Взвешенный бросок по таблице FACES."""
    return _RNG.choices(VALUES, weights=WEIGHTS, k=1)[0]


def resolve_timezone(name: str | None) -> tzinfo:
    """IANA-зона из заголовка X-Timezone, UTC при отсутствии или ошибке."""
    if not name:
        return UTZ

    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        # На Windows без пакета tzdata база зон может отсутствовать:
        # тогда честно считаем сутки по UTC.
        return UTZ


def local_today(zone: tzinfo, now: datetime | None = None) -> date:
    """Локальная дата пользователя на момент now (по умолчанию - текущий)."""
    moment = now or datetime.now(UTZ)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTZ)

    return moment.astimezone(zone).date()


def resets_at(local_date: date, zone: tzinfo) -> datetime:
    """Полночь, следующая за local_date, в зоне пользователя."""
    return datetime.combine(local_date + timedelta(days=1), time.min, tzinfo=zone)


def sort_faces(values: set[int]) -> list[Face]:
    """Выпавшие грани от самой редкой к самой частой."""
    return sorted(
        (FACES[value] for value in values),
        key=lambda face: (RARITY_ORDER.index(face.rarity), -face.weight),
    )
