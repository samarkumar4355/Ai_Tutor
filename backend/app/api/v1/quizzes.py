"""Practice quiz listing, generation, submission, and deletion endpoints."""
from __future__ import annotations

import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.models import Quiz, Workspace
from app.schemas import QuizGenerateRequest, QuizOut, QuizSubmitRequest
from app.services.quiz_service import generate_practice_quiz
from app.services.settings_service import get_runtime_config

router = APIRouter()


def _quiz_to_out(q: Quiz) -> QuizOut:
    return QuizOut(
        id=q.id,
        workspace_id=q.workspace_id,
        title=q.title,
        topic=q.topic,
        difficulty=q.difficulty,
        questions=json.loads(q.questions_json or "[]"),
        last_score=q.last_score,
        attempts_count=q.attempts_count,
        created_at=q.created_at,
    )


@router.get("", response_model=List[QuizOut])
def list_quizzes(workspace_id: str, db: Session = Depends(get_db)):
    rows = (
        db.query(Quiz)
        .filter(Quiz.workspace_id == workspace_id)
        .order_by(Quiz.created_at.desc())
        .all()
    )
    return [_quiz_to_out(q) for q in rows]


@router.post("/generate", response_model=QuizOut, status_code=201)
def generate_quiz(payload: QuizGenerateRequest, db: Session = Depends(get_db)):
    ws = db.query(Workspace).filter(Workspace.id == payload.workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")

    cfg = get_runtime_config(db)
    try:
        generated = generate_practice_quiz(
            db,
            workspace_id=payload.workspace_id,
            api_key=cfg["gemini_api_key"],
            model=cfg["llm_model"],
            topic=payload.topic,
            document_ids=payload.document_ids or None,
            difficulty=payload.difficulty,
            question_count=payload.question_count,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to generate quiz: {exc}")

    quiz = Quiz(
        workspace_id=payload.workspace_id,
        title=generated.title,
        topic=payload.topic.strip(),
        difficulty=payload.difficulty,
        questions_json=json.dumps([q.model_dump() for q in generated.questions]),
    )
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    return _quiz_to_out(quiz)


@router.post("/{quiz_id}/submit")
def submit_quiz(quiz_id: str, payload: QuizSubmitRequest, db: Session = Depends(get_db)):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    questions = json.loads(quiz.questions_json or "[]")
    total = len(questions)
    correct = 0
    results = []
    for q in questions:
        qid = q["id"]
        user_ans = payload.answers.get(qid, "")
        is_correct = user_ans == q["correct_answer"]
        if is_correct:
            correct += 1
        results.append({
            "id": qid,
            "user_answer": user_ans,
            "correct_answer": q["correct_answer"],
            "is_correct": is_correct,
            "explanation": q["explanation"],
        })

    score = round((correct / total) * 100, 1) if total > 0 else 0.0
    quiz.last_score = score
    quiz.attempts_count += 1
    db.commit()
    db.refresh(quiz)

    return {
        "quiz_id": quiz.id,
        "correct": correct,
        "total": total,
        "score": score,
        "results": results,
    }


@router.delete("/{quiz_id}", status_code=204)
def delete_quiz(quiz_id: str, db: Session = Depends(get_db)):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    db.delete(quiz)
    db.commit()
