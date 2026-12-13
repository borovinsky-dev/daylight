from fastapi import APIRouter, Request

from app.core.config import settings
from app.services.proxy import proxy_request

router = APIRouter(prefix="/api/calendar", tags=["Calendar"])


@router.api_route(
    "/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
)
async def calendar_proxy(request: Request, path: str):
    target_url = f"{settings.calendar_service_url}/{path}"

    return await proxy_request(request, target_url)
