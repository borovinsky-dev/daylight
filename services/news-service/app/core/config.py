from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

env_path = Path(__file__).resolve().parents[2]
env_file = env_path / ".env"


class Settings(BaseSettings):
    app_name: str = "news-service"
    # SQL-лог включён только при DEBUG=true (см. app/db/database.py)
    debug: bool = False

    # db
    db_url: str
    db_name: str
    db_user: str
    db_pass: str

    # GDELT DOC 2.0 API
    gdelt_api_url: str = "https://api.gdeltproject.org/api/v2/doc/doc"
    gdelt_query: str = (
        "(technology OR science OR sport OR health OR culture) sourcelang:english"
    )
    gdelt_max_records: int = 20
    gdelt_timespan: str = "1d"
    gdelt_sort: str = "hybridrel"
    gdelt_timeout_seconds: float = 30.0
    # GDELT просит не чаще одного запроса в 5 секунд: при 429 ждём и пробуем снова.
    gdelt_retry_delay_seconds: float = 5.0
    gdelt_max_retries: int = 2
    # Общий бюджет на все попытки: ответ сервиса должен укладываться
    # в таймаут API Gateway (30 секунд).
    gdelt_total_budget_seconds: float = 25.0
    gdelt_user_agent: str = "daylight-news-service/0.1"

    # Кэш новостей: свежий ответ живёт 30 минут,
    # после ошибки GDELT повторяем не раньше чем через 5 минут.
    news_cache_ttl_minutes: int = 60
    news_retry_after_minutes: int = 5
    news_max_age_days: int = 7
    # Сколько последних названий сверяем при защите от дублей.
    news_title_window: int = 500

    # Фоновое обновление: пользовательский запрос никогда не ждёт GDELT.
    # Цикл стартует при запуске сервиса и обновляет кэш с этим интервалом.
    news_background_refresh: bool = True
    news_refresh_interval_seconds: int = 600

    # Персонализация: сигналы привычек из calendar-service.
    calendar_service_url: str = "http://localhost:8000"
    internal_token: str = "change-me"
    signals_timeout_seconds: float = 2.0
    # Не ходим в calendar-service на каждый запрос ленты.
    signals_cache_ttl_seconds: int = 900
    signals_days: int = 7

    # Персонализация: интересы профиля из identity-service.
    # Не кэшируются: после сохранения интересов лента сразу пересчитывается.
    identity_service_url: str = "http://localhost:8001"
    interests_timeout_seconds: float = 2.0

    model_config = SettingsConfigDict(
        env_file=env_file,
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
