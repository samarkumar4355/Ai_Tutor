# Lumina AI — Gemini Study Tutor

A full-stack AI tutor workspace inspired by SYNAPSE AI (`Udit-Agarwal20/GemAI-assignment-3`), built with **FastAPI**, **SQLite / PostgreSQL**, **Hybrid RAG (Gemini Embeddings + BM25 + RRF)**, and **React + TypeScript + Vite**.

## Features

- **6 Pedagogical Tutor Modes**: Socratic, Deep Dive, Quick Answer, Coding Tutor, Exam Prep, and ELI5.
- **Hybrid RAG with Source Inspector**: Upload `.pdf`, `.docx`, `.txt`, `.md`, `.csv`, `.json`, or paste study notes directly. Switch between **Hybrid RAG** and **Docs Only** mode, inspect retrieved chunks, latency, and inline `[Source N]` citations.
- **Practice Lab**: Generate interactive multiple-choice quizzes grounded on your study materials using Gemini structured outputs, with instant grading and explanations.
- **Workspaces & Persistence**: Organize courses/subjects into separate workspaces; persists in SQLite locally or PostgreSQL on Render.
- **In-App Gemini Configuration**: Configure your `GEMINI_API_KEY`, pick your Gemini 4 model (`gemini-4-hydrogen`, `gemini-4-argon`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`), and test the connection directly from **Settings**.

---

## Run Locally

```bash
chmod +x start.sh
./start.sh
```

Or manually in two terminals:
1. **Backend (`http://127.0.0.1:8000`)**:
   ```bash
   cd backend
   uv sync
   .venv/bin/uvicorn app.main:app --reload --port 8000
   ```
2. **Frontend (`http://localhost:5173`)**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

---

## Deploy to GitHub + Render + Vercel

### 1. Push to GitHub
Make sure `backend/.env` is **not** committed (already excluded in `.gitignore`), then push the repository to GitHub:
```bash
git init
git add .
git commit -m "Initial Lumina AI Tutor"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### 2. Deploy Backend on Render
- In Render, click **New + -> Blueprint** and select your GitHub repository (Render reads [`render.yaml`](render.yaml) automatically, creating both `lumina-tutor-api` and a PostgreSQL database `lumina-tutor-db`).
- When prompted, enter your `GEMINI_API_KEY` environment variable.
- Wait for the deploy to finish and copy your Render URL (e.g. `https://lumina-tutor-api.onrender.com`).

*(Or deploy manually as a Web Service with Root Directory `backend`, Build Command `pip install -r requirements.txt`, Start Command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.)*

### 3. Deploy Frontend on Vercel
- In Vercel, click **Add New... -> Project** and import the same GitHub repository.
- Set **Root Directory** to `frontend` (Vercel reads [`frontend/vercel.json`](frontend/vercel.json) automatically).
- Add Environment Variable:
  - `VITE_API_BASE_URL` = `https://lumina-tutor-api.onrender.com` *(no trailing slash needed)*
- Click **Deploy**. CORS on the backend already permits `https://*.vercel.app` origins via `CORS_ORIGIN_REGEX`.
