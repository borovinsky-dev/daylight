from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.router import router as api_router
from app.db.database import engine
from app.models.base import Base
from app.utils.data_load_taro import seed_tarot_cards

# Для регистрации моделей в metadata
from app.models.dice import DiceDay, DiceRoll
from app.models.horoscope import Horoscope
from app.models.tarot import TarotCard


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: создание таблиц и загрузка справочника
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    await seed_tarot_cards()

    yield

    # Shutdown
    await engine.dispose()


app = FastAPI(title="Entertainment Service", lifespan=lifespan)

app.include_router(api_router)


@app.get("/health")
async def health_check():
    return {"status": "ok"}
