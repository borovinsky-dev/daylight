from uuid import UUID, uuid4

from sqlalchemy import Uuid, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        # В Postgres работает server_default, default нужен для SQLite в тестах.
        default=uuid4,
        server_default=text("gen_random_uuid()"),
    )
