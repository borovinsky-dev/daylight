from fastapi import APIRouter, Request

from app.core.config import settings
from app.schemas.entertainment import RevealIn
from app.services.proxy import proxy_request

router = APIRouter(prefix="/api/entertainment", tags=["Entertainment"])


@router.get("/tarot/reading")
async def get_weekly_reading(request: Request):
    return await proxy_request(
        request,
        f"{settings.entertainment_service_url}/api/tarot/reading",
    )


@router.post("/tarot/reading/reveal")
async def reveal_card(request: Request, data: RevealIn):
    return await proxy_request(
        request,
        f"{settings.entertainment_service_url}/api/tarot/reading/reveal",
        json_body=data.model_dump(mode="json"),
    )


@router.get("/horoscope/{period}")
async def get_horoscope(request: Request, period: str):
    """daily / weekly / monthly для знака из query-параметра sign."""
    target_url = f"{settings.entertainment_service_url}/api/horoscope/{period}"

    return await proxy_request(request, target_url)
