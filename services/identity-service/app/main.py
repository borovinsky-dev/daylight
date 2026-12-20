from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.auth import router as auth_router
from app.api.internal import router as internal_router
from app.db.db_connection import engine
from app.models.base import Base

# Для регистрации моделей
from app.models.refresh_token import RefreshToken


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    yield

    # Shutdown
    await engine.dispose()


app = FastAPI(
    title="Identity Service",
    lifespan=lifespan,
)

app.include_router(auth_router)
app.include_router(internal_router)


@app.get("/health")
async def health_check():
    return {"status": "ok"}
