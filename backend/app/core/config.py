import os
# pyrefly: ignore [missing-import]
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", case_sensitive=True)

    PROJECT_NAME: str = "AgriTwin Nexus API"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"
    
    SECRET_KEY: str = os.getenv("SECRET_KEY", "agritwin_super_secret_jwt_key_2026")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7 # 7 days
    
    # Database URL (Defaults to SQLite agritwin.db for zero-config deployment)
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "sqlite:///./agritwin.db"
    )

    # Google Earth Engine (GEE) Configuration
    GEE_PROJECT_ID: str = os.getenv("GEE_PROJECT_ID", "")
    GEE_SERVICE_ACCOUNT: str = os.getenv("GEE_SERVICE_ACCOUNT", "")
    GEE_PRIVATE_KEY: str = os.getenv("GEE_PRIVATE_KEY", "")
    GEE_SERVICE_ACCOUNT_KEY_FILE: str = os.getenv("GEE_SERVICE_ACCOUNT_KEY_FILE", "")

    # Meteorological Weather API Key (OpenWeatherMap / Open-Meteo)
    WEATHER_API_KEY: str = os.getenv("WEATHER_API_KEY", "")

    # Outbound email (SMTP). Leave SMTP_HOST empty to disable email sending.
    SMTP_HOST: str = os.getenv("SMTP_HOST", "")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USERNAME: str = os.getenv("SMTP_USERNAME", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "")
    SMTP_FROM_NAME: str = os.getenv("SMTP_FROM_NAME", "AgriTwin Nexus")
    SMTP_USE_SSL: bool = os.getenv("SMTP_USE_SSL", "false").lower() == "true"
    SMTP_USE_TLS: bool = os.getenv("SMTP_USE_TLS", "true").lower() == "true"

    # Alert checks run every five minutes by default. Set to 0 to disable them.
    ALERT_INTERVAL_SECONDS: int = int(os.getenv("ALERT_INTERVAL_SECONDS", "300"))

    # Optional Devanagari-capable TrueType font for Hindi/Marathi PDF reports.
    REPORT_PDF_FONT_PATH: str = os.getenv("REPORT_PDF_FONT_PATH", "")

settings = Settings()
