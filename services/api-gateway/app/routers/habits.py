from fastapi import APIRouter, Request

from app.core.config import settings
from app.services.proxy import proxy_request

router = APIRouter(prefix="/api/habits", tags=["Habits"])


@router.api_route(
    "",
    methods=["GET", "POST"],
)
async def habits_root(request: Request):
    """GET/POST /api/habits -> calendar-service /habits.

    /internal/* сюда не попадает: проксируются только пути /habits/...
    """
    return await proxy_request(
        request,
        f"{settings.calendar_service_url}/habits",
    )


@router.api_route(
    "/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
)
async def habits_proxy(request: Request, path: str):
    target_url = f"{settings.calendar_service_url}/habits/{path}"

    return await proxy_request(request, target_url)
