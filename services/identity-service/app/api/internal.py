from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.api.dependencies import InternalAuthDep, SessionDep
from app.services.auth import AuthService

router = APIRouter(prefix="/internal", tags=["Internal"])

class UserInterestsOut(BaseModel):
    user_id: UUID
    interests: list[str] = Field(default_factory=list)

@router.get("/users/{user_id}/interests", response_model=UserInterestsOut)
async def user_interests(
    user_id: UUID,
    session: SessionDep,
    _auth: InternalAuthDep,
):
    """Интересы пользователя (для news-service).

    Доступно только между сервисами: X-Internal-Token, шлюз сюда не проксирует.
    """
    try:
        user = await AuthService(session).get_user(user_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return UserInterestsOut(user_id=user.id, interests=user.interests)
