from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.router import router as api_router
from app.db.database import engine

# Для регистрации моделей в metadata
from app.models.habit import Base, Habit, HabitMark


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: создание таблиц
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    yield

    # Shutdown
    await engine.dispose()


app = FastAPI(title="Calendar Service", lifespan=lifespan)

app.include_router(api_router)


@app.get("/health")
async def health_check():
    return {"status": "ok"}
