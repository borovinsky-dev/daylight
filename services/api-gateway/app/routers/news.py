from fastapi import APIRouter, Request

from app.core.config import settings
from app.services.proxy import proxy_request

router = APIRouter(prefix="/api/news", tags=["News"])


@router.get("")
async def get_news(request: Request):
    """GET /api/news -> news-service /news (limit идёт query-параметром)."""
    return await proxy_request(
        request,
        f"{settings.news_service_url}/news",
    )


# Явные маршруты: общий /{path} мапится в /news-service/{path}
# без префикса /news, поэтому /api/news/{id}/feedback через него не пройдёт.
@router.get("/personalization")
async def get_personalization(request: Request):
    """Что влияет на ленту: сигналы, веса и история голосов."""
    return await proxy_request(
        request,
        f"{settings.news_service_url}/news/personalization",
    )

@router.put("/{article_id}/feedback")
async def put_feedback(request: Request, article_id: int):
    return await proxy_request(
        request,
        f"{settings.news_service_url}/news/{article_id}/feedback",
    )


@router.delete("/{article_id}/feedback")
async def delete_feedback(request: Request, article_id: int):
    return await proxy_request(
        request,
        f"{settings.news_service_url}/news/{article_id}/feedback",
    )


@router.api_route(
    "/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
)
async def news_proxy(request: Request, path: str):
    target_url = f"{settings.news_service_url}/{path}"

    return await proxy_request(request, target_url)
