from sqlalchemy import String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class Horoscope(Base):
    """Кэш прогнозов: один прогноз на знак, период и ключ периода."""

    __tablename__ = "horoscopes"

    __table_args__ = (
        UniqueConstraint(
            "sign",
            "period",
            "cache_key",
            name="uq_horoscope_sign_period_date",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)

    sign: Mapped[str] = mapped_column(String(20), nullable=False)
    period: Mapped[str] = mapped_column(String(10), nullable=False)

    cache_key: Mapped[str] = mapped_column(String(10), nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False)

    horoscope: Mapped[str] = mapped_column(Text, nullable=False)
