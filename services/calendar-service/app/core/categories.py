"""Категории привычек: единый список в одном месте.

Значения в lowercase. Категории, совпадающие с интересами
(identity-service app/core/interests.py), называются одинаково, чтобы
ранжирование новостей работало согласованно.
"""

from enum import StrEnum


class HabitCategory(StrEnum):
    SPORT = "sport"
    HEALTH = "health"
    TECHNOLOGY = "technology"
    SCIENCE = "science"
    CULTURE = "culture"
    EDUCATION = "education"
    FINANCE = "finance"
    NATURE = "nature"
    CREATIVITY = "creativity"
    SOCIAL = "social"
    CAREER = "career"
    MINDFULNESS = "mindfulness"
    TRAVEL = "travel"
    COOKING = "cooking"


HABIT_CATEGORIES: tuple[str, ...] = tuple(category.value for category in HabitCategory)
