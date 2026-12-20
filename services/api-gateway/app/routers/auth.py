from fastapi import APIRouter, Request

from app.core.config import settings
from app.schemas.auth import RegisterIn, LoginIn, TokenResponse, UserResponse, UserUpdate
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


@router.post("/refresh", response_model=TokenResponse)
async def refresh(request: Request):
    return await proxy_request(
        request,
        f"{settings.identity_service_url}/auth/refresh",
    )

@router.get("/interests", response_model=list[str])
async def interests(request: Request):
    """Допустимые интересы: публичный список из identity-service."""
    return await proxy_request(
        request,
        f"{settings.identity_service_url}/auth/interests",
    )


@router.post("/logout", status_code=204)
async def logout(request: Request):
    return await proxy_request(
        request,
        f"{settings.identity_service_url}/auth/logout",
    )


@router.get("/me", response_model=UserResponse)
async def me(request: Request):
    return await proxy_request(
        request,
        f"{settings.identity_service_url}/auth/me",
    )


@router.patch("/me", response_model=UserResponse)
async def update_me(request: Request, data: UserUpdate):
    return await proxy_request(
        request,
        f"{settings.identity_service_url}/auth/me",
        json_body=data.model_dump(mode="json", exclude_unset=True),
    )
