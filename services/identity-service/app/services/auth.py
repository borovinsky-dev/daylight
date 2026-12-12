from datetime import datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.password import hash_password, verify_password
from app.core.jwt import (
    create_access_token,
    create_refresh_token,
    hash_refresh_token,
)
from app.models.user import User
from app.models.refresh_token import RefreshToken
from app.repositories.user import UserRepo
from app.repositories.refresh_token import RefreshTokenRepo
from app.schemas.auth import (
    LoginIn,
    LoginResponse,
    RegisterIn,
    RegisterResponse,
)
from app.schemas.user import UserResponse


class AuthService:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.user_repo = UserRepo(session)
        self.refresh_token_repo = RefreshTokenRepo(session)

    async def register(self, data: RegisterIn) -> RegisterResponse:
        try:
            email = data.email.strip().lower()

            existing_user = await self.user_repo.get_by_email(email)

            if existing_user is not None:
                raise ValueError("User with this email already exists")

            user = User(
                email=email,
                username=data.username,
                password_hash=hash_password(data.password),
            )

            await self.user_repo.create(user)
            await self.session.commit()

            return RegisterResponse(user=UserResponse.model_validate(user))

        except Exception:
            await self.session.rollback()
            raise

    async def login(self, data: LoginIn) -> LoginResponse:
        try:
            email = data.email.strip().lower()

            user = await self.user_repo.get_by_email(email)

            if user is None:
                raise ValueError("Invalid email or password")

            if not user.is_active:
                raise ValueError("User account is inactive")

            if not verify_password(data.password, user.password_hash):
                raise ValueError("Invalid email or password")

            access_token = create_access_token(user.id)

            refresh_token = create_refresh_token()
            refresh_token_hash = hash_refresh_token(refresh_token)

            expires_at = datetime.now(timezone.utc) + timedelta(
                days=settings.refresh_token_expire_days
            )

            token_record = RefreshToken(
                user_id=user.id,
                token_hash=refresh_token_hash,
                expires_at=expires_at,
            )

            await self.refresh_token_repo.create(token_record)
            await self.session.commit()

            return LoginResponse(
                access_token=access_token,
                refresh_token=refresh_token,
                expires_in=settings.access_token_expire_minutes * 60,
                user=UserResponse.model_validate(user),
            )

        except Exception:
            await self.session.rollback()
            raise
