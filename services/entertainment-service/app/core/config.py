from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

env_path = Path(__file__).resolve().parents[2]
env_file = env_path / ".env"


class Settings(BaseSettings):
    app_name: str = "entertainment-service"
    # SQL-лог включён только при DEBUG=true (см. app/db/database.py)
    debug: bool = False

    # db
    db_url: str
    db_name: str
    db_user: str
    db_pass: str

    # внешние API
    horoscope_api_url: str = "https://freehoroscopeapi.com/api/v1/get-horoscope"

    model_config = SettingsConfigDict(
        env_file=env_file,
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
