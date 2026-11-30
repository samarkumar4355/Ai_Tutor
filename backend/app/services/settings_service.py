"""Runtime settings helper backed by SQLite app_settings with .env fallback."""
from __future__ import annotations

from typing import Optional
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import AppSetting

SUPPORTED_MODELS = [
    {"id": "gemini-4-hydrogen", "label": "Gemini 4 Hydrogen", "description": "Fast, balanced reasoning for everyday tutoring"},
    {"id": "gemini-4-argon", "label": "Gemini 4 Argon", "description": "Efficient frontier reasoning for coding and research"},
    {"id": "gemini-4-neon", "label": "Gemini 4 Neon", "description": "Frontier intelligence for complex problems"},
    {"id": "gemini-4-carbon", "label": "Gemini 4 Carbon", "description": "Deepest reasoning for proofs and synthesis"},
    {"id": "gemini-3.5-flash-lite", "label": "Gemini 3.5 Flash-Lite", "description": "Ultra-fast, lightweight responses"},
]


def _get_db_setting(db: Session, key: str) -> Optional[str]:
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    return row.value if row else None


def _set_db_setting(db: Session, key: str, value: str) -> None:
    row = db.query(AppSetting).filter(AppSetting.key == key).first()
    if row:
        row.value = value
    else:
        db.add(AppSetting(key=key, value=value))
    db.commit()


def get_runtime_config(db: Session) -> dict:
    """Return effective runtime configuration (DB overrides .env defaults)."""
    api_key = _get_db_setting(db, "gemini_api_key")
    if api_key is None:
        api_key = settings.GEMINI_API_KEY

    llm_model = _get_db_setting(db, "llm_model") or settings.LLM_MODEL
    embedding_model = _get_db_setting(db, "embedding_model") or settings.EMBEDDING_MODEL
    default_tutor_mode = _get_db_setting(db, "default_tutor_mode") or "socratic"
    default_knowledge_scope = _get_db_setting(db, "default_knowledge_scope") or "hybrid"
    temperature = float(_get_db_setting(db, "temperature") or "0.4")

    return {
        "gemini_api_key": api_key,
        "has_api_key": bool(api_key and api_key.strip()),
        "masked_api_key": _mask_key(api_key),
        "llm_model": llm_model,
        "embedding_model": embedding_model,
        "default_tutor_mode": default_tutor_mode,
        "default_knowledge_scope": default_knowledge_scope,
        "temperature": temperature,
        "supported_models": SUPPORTED_MODELS,
    }


def update_runtime_config(
    db: Session,
    *,
    gemini_api_key: Optional[str] = None,
    llm_model: Optional[str] = None,
    embedding_model: Optional[str] = None,
    default_tutor_mode: Optional[str] = None,
    default_knowledge_scope: Optional[str] = None,
    temperature: Optional[float] = None,
) -> dict:
    if gemini_api_key is not None:
        _set_db_setting(db, "gemini_api_key", gemini_api_key.strip())
    if llm_model is not None:
        _set_db_setting(db, "llm_model", llm_model.strip())
    if embedding_model is not None:
        _set_db_setting(db, "embedding_model", embedding_model.strip())
    if default_tutor_mode is not None:
        _set_db_setting(db, "default_tutor_mode", default_tutor_mode.strip())
    if default_knowledge_scope is not None:
        _set_db_setting(db, "default_knowledge_scope", default_knowledge_scope.strip())
    if temperature is not None:
        _set_db_setting(db, "temperature", str(max(0.0, min(1.5, temperature))))
    return get_runtime_config(db)


def _mask_key(key: str) -> str:
    if not key or len(key.strip()) < 8:
        return ""
    k = key.strip()
    return f"{k[:4]}••••••••{k[-4:]}"
