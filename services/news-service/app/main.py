from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.router import router as api_router
from app.core.background import start_refresh_task, stop_refresh_task
from app.db.database import engine
from app.models.base import Base

# Для регистрации моделей в metadata
from app.models.news import NewsArticle, NewsFeedback, NewsFetchState


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: создание таблиц
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    # Фоновое обновление ленты: запросы пользователей не ждут GDELT.
    refresh_task = start_refresh_task()

    yield

    # Shutdown
    await stop_refresh_task(refresh_task)
    await engine.dispose()


app = FastAPI(title="News Service", lifespan=lifespan)

app.include_router(api_router)


@app.get("/health")
async def health_check():
    return {"status": "ok"}
