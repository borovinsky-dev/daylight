from uuid import UUID
from datetime import date
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.interests import validate_interests

class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    username: str
    # Профиль необязателен: пользователь может оставить поля пустыми.
    first_name: str | None = None
    last_name: str | None = None
    birth_date: date | None = None
    interests: list[str] = Field(default_factory=list)

# Все поля опциональны: PATCH меняет только то, что пришло.
# Явный null очищает профильное поле (имя, фамилия, дата рождения).
class UserUpdate(BaseModel):
    email: EmailStr | None = None
    username: str | None = Field(
        default=None,
        min_length=3,
        max_length=50,
    )
    first_name: str | None = Field(default=None, max_length=50)
    last_name: str | None = Field(default=None, max_length=50)
    birth_date: date | None = None
    # null означает «не менять», очистка - пустым списком []
    interests: list[str] | None = None

    @field_validator("interests")
    @classmethod
    def validate_interests_field(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return validate_interests(value)
