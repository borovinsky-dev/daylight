"""Интересы пользователя: единый список значений в одном месте.

Значения в lowercase. Пересекающиеся с категориями привычек темы
(sport, health, technology, science) называются одинаково, чтобы
ранжирование новостей работало согласованно для интересов и привычек.
"""

from enum import StrEnum


class Interest(StrEnum):
    TECHNOLOGY = "technology"
    SCIENCE = "science"
    ART = "art"
    MUSIC = "music"
    FILM = "film"
    SPORT = "sport"
    BUSINESS = "business"
    TRAVEL = "travel"
    DESIGN = "design"
    HEALTH = "health"
    GAMES = "games"
    POLITICS = "politics"
    COOKING = "cooking"
    LITERATURE = "literature"
    HISTORY = "history"
    SPACE = "space"
    NATURE = "nature"
    ANIMALS = "animals"
    PSYCHOLOGY = "psychology"
    FASHION = "fashion"
    PHOTOGRAPHY = "photography"
    THEATER = "theater"
    AUTOMOTIVE = "automotive"
    FINANCE = "finance"
    EDUCATION = "education"
    LAW = "law"
    MILITARY = "military"
    RELIGION = "religion"
    ARCHITECTURE = "architecture"
    DANCE = "dance"
    ANIME = "anime"
    BOOKS = "books"
    TV = "tv"
    WELLNESS = "wellness"
    ENVIRONMENT = "environment"
    ASTRONOMY = "astronomy"


INTERESTS: tuple[str, ...] = tuple(interest.value for interest in Interest)

MAX_INTERESTS = 15


def validate_interests(values: list[str]) -> list[str]:
    """Нормализует и проверяет список интересов.

    Допустимы только значения из INTERESTS, без дублей, не больше
    MAX_INTERESTS. Пустой список допустим. Порядок пользователя сохраняется.
    """
    cleaned: list[str] = []

    for raw in values:
        value = raw.strip().lower()

        if value not in INTERESTS:
            raise ValueError(f"Unknown interest: {value}")

        if value in cleaned:
            raise ValueError(f"Duplicate interest: {value}")

        cleaned.append(value)

    if len(cleaned) > MAX_INTERESTS:
        raise ValueError(f"At most {MAX_INTERESTS} interests allowed")

    return cleaned
