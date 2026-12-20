from datetime import datetime, timedelta, timezone
from uuid import UUID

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
from app.schemas.user import UserResponse, UserUpdate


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

            result = await self._issue_tokens(user)
            await self.session.commit()

            return result

        except Exception:
            await self.session.rollback()
            raise

    async def refresh(self, raw_refresh_token: str) -> LoginResponse:
        """Обмен refresh-токена на новую пару токенов (ротация)."""
        try:
            record = await self.refresh_token_repo.get_by_hash(
                hash_refresh_token(raw_refresh_token)
            )

            if record is None:
                raise ValueError("Invalid refresh token")

            if record.revoked_at is not None:
                # Токен уже обменяли, а им пользуются снова: возможна кража.
                # Отзываем все токены пользователя, нужен новый вход.
                await self.refresh_token_repo.revoke_all_by_user_id(record.user_id)
                await self.session.commit()
                raise ValueError("Refresh token has been revoked")

            if record.expires_at <= datetime.now(timezone.utc):
                raise ValueError("Refresh token expired")

            user = await self.user_repo.get_by_id(record.user_id)

            if user is None or not user.is_active:
                raise ValueError("User not found or inactive")

            await self.refresh_token_repo.revoke(record.id)

            result = await self._issue_tokens(user)
            await self.session.commit()

            return result

        except Exception:
            await self.session.rollback()
            raise

    async def logout(self, raw_refresh_token: str | None) -> None:
        """Отзывает текущий refresh-токен. Без токена ничего не делает."""
        if not raw_refresh_token:
            return

        try:
            record = await self.refresh_token_repo.get_by_hash(
                hash_refresh_token(raw_refresh_token)
            )

            if record is not None and record.revoked_at is None:
                await self.refresh_token_repo.revoke(record.id)
                await self.session.commit()

        except Exception:
            await self.session.rollback()
            raise

    async def get_user(self, user_id: UUID) -> UserResponse:
        user = await self.user_repo.get_by_id(user_id)

        if user is None or not user.is_active:
            raise ValueError("User not found")

        return UserResponse.model_validate(user)

    async def update_user(self, user_id: UUID, data: UserUpdate) -> UserResponse:
        """Обновляет аккаунт (email, username) и профиль (имя, фамилия,
        дата рождения). Меняются только переданные поля."""
        changes = data.model_dump(exclude_unset=True)

        # interests: null означает «не менять», очистка - пустым списком [].
        if changes.get("interests") is None:
            changes.pop("interests", None)

        if not changes:
            return await self.get_user(user_id)

        try:
            user = await self.user_repo.get_by_id(user_id)

            if user is None or not user.is_active:
                raise ValueError("User not found")

            if "email" in changes and changes["email"] is not None:
                email = str(changes["email"]).strip().lower()

                existing_user = await self.user_repo.get_by_email(email)

                if existing_user is not None and existing_user.id != user_id:
                    raise ValueError("User with this email already exists")

                changes["email"] = email

            updated_user = await self.user_repo.update(user_id, changes)
            await self.session.commit()

            return UserResponse.model_validate(updated_user)

        except Exception:
            await self.session.rollback()
            raise

    async def _issue_tokens(self, user: User) -> LoginResponse:
        """Создаёт access и refresh токены и сохраняет хеш refresh в БД.
        Коммит делает вызывающий метод."""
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

        return LoginResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            expires_in=settings.access_token_expire_minutes * 60,
            user=UserResponse.model_validate(user),
        )
