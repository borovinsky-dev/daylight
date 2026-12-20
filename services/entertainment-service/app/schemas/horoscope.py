from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class HoroscopePeriod(StrEnum):
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"


class HoroscopeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sign: str
    period: HoroscopePeriod
    date: str
    horoscope: str

    # true, если внешний API был недоступен и текст собран локально
    fallback: bool = False


class HoroscopeAPIData(BaseModel):
    date: str
    period: HoroscopePeriod
    sign: str
    horoscope: str


class HoroscopeAPIResponse(BaseModel):
    data: HoroscopeAPIData
