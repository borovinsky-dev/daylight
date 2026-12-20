from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

env_path = Path(__file__).resolve().parents[2]
env_file = env_path / ".env"


class Settings(BaseSettings):
    app_name: str = "identity-service"
    # SQL-лог включён только при DEBUG=true (см. app/db/db_connection.py)
    debug: bool = False

    # db
    db_url: str
    db_user: str
    db_pass: str

    # jwt
    jwt_secret_key: str
    jwt_algorithm: str

    # tokens
    access_token_expire_minutes: int
    refresh_token_expire_days: int

    # Общий секрет для внутренних эндпоинтов между сервисами
    internal_token: str = "change-me"

    model_config = SettingsConfigDict(
        env_file=env_file,
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
