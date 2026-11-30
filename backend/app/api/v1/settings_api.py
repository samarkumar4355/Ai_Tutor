"""Runtime settings and Gemini API key verification endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas import SettingsUpdate
from app.services.settings_service import get_runtime_config, update_runtime_config

router = APIRouter()


def _public_settings(cfg: dict) -> dict:
    return {
        "has_api_key": cfg["has_api_key"],
        "masked_api_key": cfg["masked_api_key"],
        "llm_model": cfg["llm_model"],
        "embedding_model": cfg["embedding_model"],
        "default_tutor_mode": cfg["default_tutor_mode"],
        "default_knowledge_scope": cfg["default_knowledge_scope"],
        "temperature": cfg["temperature"],
        "supported_models": cfg["supported_models"],
    }


@router.get("")
def read_settings(db: Session = Depends(get_db)):
    return _public_settings(get_runtime_config(db))


@router.put("")
def write_settings(payload: SettingsUpdate, db: Session = Depends(get_db)):
    cfg = update_runtime_config(
        db,
        gemini_api_key=payload.gemini_api_key,
        llm_model=payload.llm_model,
        embedding_model=payload.embedding_model,
        default_tutor_mode=payload.default_tutor_mode,
        default_knowledge_scope=payload.default_knowledge_scope,
        temperature=payload.temperature,
    )
    return _public_settings(cfg)


@router.post("/test-key")
def test_gemini_key(db: Session = Depends(get_db)):
    cfg = get_runtime_config(db)
    api_key = cfg["gemini_api_key"]
    if not api_key:
        raise HTTPException(status_code=400, detail="No Gemini API key configured.")
    try:
        from google import genai
        client = genai.Client(api_key=api_key)
        res = client.interactions.create(
            model=cfg["llm_model"],
            input="Reply with the single word: OK",
            store=False,
        )
        return {"ok": True, "model": cfg["llm_model"], "reply": (res.output_text or "").strip()}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Gemini key check failed: {exc}")
