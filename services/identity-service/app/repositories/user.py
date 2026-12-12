from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.user import User


class UserRepo:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    # уникальное поле в БД
    async def get_by_id(self, id: UUID) -> User | None:
        return await self.session.get(User, id)

    # уникальное поле в БД
    async def get_by_email(self, email: str) -> User | None:
        stmt = select(User).where(User.email == email)
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def create(self, user: User) -> User:
        self.session.add(user)
        # await self.session.commit()
        # await self.session.refresh(user)
        await self.session.flush()
        return user

    async def update(
        self,
        user_id: UUID,
        data: dict,
    ) -> User | None:
        user = await self.session.get(User, user_id)

        if user is None:
            return None

        for key, value in data.items():
            setattr(user, key, value)

        # await self.session.commit()
        # await self.session.refresh(user)
        await self.session.flush()

        return user
