from typing import Annotated
from uuid import UUID
from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.db_connection import get_async_session
from app.services.auth import AuthService

SessionDep = Annotated[AsyncSession, Depends(get_async_session)]


def get_auth_service(session: SessionDep) -> AuthService:
    return AuthService(session)


def get_current_user_id(
    x_user_id: Annotated[str | None, Header()] = None,
) -> UUID:
    """ID пользователя приходит от API Gateway после проверки access-токена.
    Порт сервиса не должен быть доступен снаружи сети docker."""
    if not x_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    try:
        return UUID(x_user_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        ) from exc


def verify_internal_token(
    x_internal_token: Annotated[str | None, Header()] = None,
) -> None:
    """Внутренние эндпоинты доступны только между сервисами по общему секрету."""
    if not x_internal_token or x_internal_token != settings.internal_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden",
        )

AuthServiceDep = Annotated[AuthService, Depends(get_auth_service)]
CurrentUserIdDep = Annotated[UUID, Depends(get_current_user_id)]
InternalAuthDep = Annotated[None, Depends(verify_internal_token)]
