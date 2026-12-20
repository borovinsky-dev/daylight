from typing import Annotated

from fastapi import (
    APIRouter,
    Cookie,
    HTTPException,
    Response,
    status,
)
from fastapi.responses import JSONResponse

from app.api.dependencies import AuthServiceDep, CurrentUserIdDep
from app.core.config import settings
from app.core.interests import INTERESTS
from app.schemas.auth import LoginIn, RegisterIn
from app.schemas.auth import TokenResponse
from app.schemas.auth import RegisterResponse
from app.schemas.user import UserResponse, UserUpdate

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE_NAME = "refresh_token"
REFRESH_COOKIE_PATH = "/auth"


def set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=False,  # включить True, когда появится HTTPS
        samesite="lax",
        max_age=settings.refresh_token_expire_days * 24 * 60 * 60,
        path=REFRESH_COOKIE_PATH,
    )


def delete_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=REFRESH_COOKIE_PATH,
        httponly=True,
        secure=False,
        samesite="lax",
    )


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

    set_refresh_cookie(response, result.refresh_token)

    return TokenResponse(
        access_token=result.access_token,
        expires_in=result.expires_in,
        user=result.user,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh(
    response: Response,
    auth_service: AuthServiceDep,
    refresh_token: Annotated[str | None, Cookie()] = None,
) -> TokenResponse | JSONResponse:
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing refresh token",
        )

    try:
        result = await auth_service.refresh(refresh_token)

    except ValueError as exc:
        # HTTPException потерял бы заголовок удаления cookie,
        # поэтому отдаём ответ вручную
        error = JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": str(exc)},
        )
        delete_refresh_cookie(error)
        return error

    set_refresh_cookie(response, result.refresh_token)

    return TokenResponse(
        access_token=result.access_token,
        expires_in=result.expires_in,
        user=result.user,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    auth_service: AuthServiceDep,
    refresh_token: Annotated[str | None, Cookie()] = None,
) -> Response:
    await auth_service.logout(refresh_token)

    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    delete_refresh_cookie(response)
    return response


@router.get("/interests", response_model=list[str])
async def list_interests() -> list[str]:
    """Допустимые интересы: фронт берёт список отсюда, без дублирования."""
    return list(INTERESTS)

@router.get("/me", response_model=UserResponse)
async def me(
    user_id: CurrentUserIdDep,
    auth_service: AuthServiceDep,
) -> UserResponse:
    try:
        return await auth_service.get_user(user_id)

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from exc


@router.patch("/me", response_model=UserResponse)
async def update_me(
    data: UserUpdate,
    user_id: CurrentUserIdDep,
    auth_service: AuthServiceDep,
) -> UserResponse:
    try:
        return await auth_service.update_user(user_id, data)

    except ValueError as exc:
        # Email уже занят другим пользователем
        status_code = (
            status.HTTP_409_CONFLICT
            if str(exc) == "User with this email already exists"
            else status.HTTP_401_UNAUTHORIZED
        )
        raise HTTPException(status_code=status_code, detail=str(exc)) from exc
