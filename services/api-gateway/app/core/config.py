from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    identity_service_url: str
    calendar_service_url: str
    news_service_url: str
    entertainment_service_url: str

    jwt_secret_key: str
    jwt_algorithm: str

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
    )


settings = Settings()
