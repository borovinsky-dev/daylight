from fastapi import APIRouter, HTTPException, Response, status

from app.api.dependencies import AuthServiceDep
from app.core.config import settings
from app.schemas.auth import LoginIn, RegisterIn
from app.schemas.auth import TokenResponse
from app.schemas.auth import LoginResponse, RegisterResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register(
    data: RegisterIn,
    auth_service: AuthServiceDep,
) -> RegisterResponse:
    try:
        return await auth_service.register(data)

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc


@router.post("/login", response_model=TokenResponse)
async def login(
    data: LoginIn,
    response: Response,
    auth_service: AuthServiceDep,
) -> TokenResponse:
    try:
        result = await auth_service.login(data)

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from exc

    response.set_cookie(
        key="refresh_token",
        value=result.refresh_token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=settings.refresh_token_expire_days * 24 * 60 * 60,
        path="/auth",
    )

    return TokenResponse(
        access_token=result.access_token,
        expires_in=result.expires_in,
        user=result.user,
    )
