from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI

from app.middleware.authentication import AuthenticationMiddleware
from app.routers.auth import router as auth_router
from app.routers.entertainment import router as entertainment_router
from app.routers.habits import router as habits_router
from app.routers.news import router as news_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.http_client = httpx.AsyncClient(timeout=30.0)

    yield

    await app.state.http_client.aclose()


app = FastAPI(
    title="Daylight API Gateway",
    lifespan=lifespan,
)

app.add_middleware(AuthenticationMiddleware)

app.include_router(auth_router)
app.include_router(entertainment_router)
app.include_router(news_router)
app.include_router(habits_router)


@app.get("/health")
async def health_check():
    return {"status": "ok"}
