"""Pydantic-схемы кубика."""

from datetime import date, datetime

from pydantic import BaseModel


class RollOut(BaseModel):
    value: int
    emoji: str
    rarity: str
    created_at: datetime


class DropOut(BaseModel):
    value: int
    emoji: str
    rarity: str
    count: int


class DiceStateOut(BaseModel):
    date: date
    limit: int
    used: int
    remaining: int
    resets_at: datetime
    last_roll: RollOut | None
    drops: list[DropOut]


class DiceRollOut(DiceStateOut):
    roll: RollOut
