from fastapi import APIRouter, Request

from app.core.config import settings
from app.schemas.auth import RegisterIn, LoginIn
from app.services.proxy import proxy_request

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register")
async def register(request: Request, data: RegisterIn):
    return await proxy_request(
        request,
        f"{settings.identity_service_url}/auth/register",
        json_body=data.model_dump(mode="json"),
    )


@router.post("/login")
async def login(request: Request, data: LoginIn):
    return await proxy_request(
        request,
        f"{settings.identity_service_url}/auth/login",
        json_body=data.model_dump(mode="json"),
    )
