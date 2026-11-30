"""Application configuration using Pydantic Settings."""
from __future__ import annotations

from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Lumina AI Tutor"
    APP_VERSION: str = "1.0.0"

    GEMINI_API_KEY: str = ""
    LLM_MODEL: str = "gemini-4-hydrogen"
    EMBEDDING_MODEL: str = "gemini-embedding-001"

    DATABASE_URL: str = "sqlite:///./data/lumina.db"
    UPLOAD_DIR: str = "./data/uploads"

    CHUNK_TARGET_TOKENS: int = 420
    CHUNK_OVERLAP_TOKENS: int = 60
    RETRIEVAL_TOP_K: int = 12
    FINAL_CONTEXT_K: int = 6
    MAX_CONTEXT_TOKENS: int = 6000

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    CORS_ORIGIN_REGEX: str = r"https://.*\.vercel\.app"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def sqlalchemy_database_url(self) -> str:
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    def ensure_dirs(self) -> None:
        Path(self.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
        if self.DATABASE_URL.startswith("sqlite:///"):
            db_path = Path(self.DATABASE_URL.replace("sqlite:///", ""))
            db_path.parent.mkdir(parents=True, exist_ok=True)


settings = Settings()
settings.ensure_dirs()
