# EduMate AI – CSE276 Foundations of Artificial Intelligence & Conversational RAG Platform

EduMate AI is a full-stack, authenticated AI study platform designed around the **CSE276 – Foundations of Artificial Intelligence** syllabus (Units I–VI). It combines natural ChatGPT-style conversation, source-grounded Retrieval-Augmented Generation (RAG), VARK learning-style adaptation, interactive algorithm visualizers, logic/Bayesian reasoning tools, multi-agent simulation, ML/DL/RL labs, and a separate Python FastAPI microservice.

## Key Features

- **User Sign-In & Per-User Isolation**: Firebase Google Sign-In (`signInWithPopup`) with server-side ID token verification (`Authorization: Bearer <token>`), Firestore profile sync, and strict `user_id` isolation across SQLite tables and vector caches.
- **Natural Conversational AI & VARK Studio**: SSE-streamed Gemini responses with KaTeX math, syntax-highlighted code blocks, chat sidebar history, continuous voice conversation, multimodal file ingestion (`.pdf` + Gemini OCR fallback, `.docx`, `.pptx`, `.txt`, `.md`, images), and interactive **Visual / Auditory / Reading & Writing / Kinesthetic / Auto-Adaptive** workflows.
- **Strict Course RAG & Hallucination Guard**: Cosine-similarity vector retrieval with verifiable page/section citations, out-of-syllabus refusal guard, live 10-stage pipeline monitor, and Chunking Experiment A/B/C comparisons.
- **CSE276 AI Algorithm Lab (Unit II)**: Step-by-step animated visualizations of **BFS**, **DFS**, **Greedy Best-First**, **A\*** (`f = g + h` with reverse-Dijkstra admissibility verification), and **Hill Climbing** with interactive graph editing and Frontier Queue/Stack/Priority Queue inspection.
- **Smart Study Planner (Unit I & II)**: State-space problem formulation (`Initial -> Actions -> Cost/Heuristic -> Goal` via A\*), **Hill Climbing Schedule Optimizer** with Recharts convergence plotting, Heuristic Priority Calculator, and Explainable IF-THEN Expert System rules (`"Why was this recommended?"`).
- **Knowledge Representation & Reasoning (Unit II)**: Interactive **React Flow (`@xyflow/react`)** Knowledge Graph, CSE276 Topic Frames & Semantic Network, Propositional Logic Recursive-Descent Parser & Truth Table Evaluator, First-Order Logic (FOL) Unification Forward Chainer, and Bayesian Mastery Updater.
- **Intelligent Agents & ML/DL/RL Hub (Units III–IV)**: **Multi-Agent Coordinator** (Tutor, Study Planner, Assessment, Revision, Progress, Recommendation Agents + PEAS framework), interactive simulator for all **5 Agent Architectures**, **Ridge Regression + Exact Linear SHAP**, **K-Means Clustering**, **Q-Learning Policy**, **Backpropagation MLP (`5 -> 4 -> 1`)**, **In-Browser Tiny AI TF-IDF Intent Classifier**, and optional **Ollama** local LLM integration.
- **Prompt Engineering Lab & CSE276 Viva Showcase (Units V–VI)**: Side-by-side prompting comparison (`Zero-Shot`, `Few-Shot`, `Role-Based`, `Context RAG`, `Structured JSON`, `Task Decomposition`), Curriculum Tracker (Units I–VI), and Interactive Viva Evaluation Showcase.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, React Flow (`@xyflow/react`), Framer Motion, KaTeX, Firebase Web SDK, Vite
- **Primary Backend**: Express (`server.ts`), `@google/genai`, `firebase-admin`, `sql.js` (SQLite), `pdfjs-dist`, `mammoth`, `jszip`, `multer`
- **Deterministic TS AI Engines**: `/server/ai/{searchAlgorithms,knowledgeReasoning,intelligentAgents,mlEngine}.ts`
- **Optional Python FastAPI Microservice (`/python_backend/`)**: Python FastAPI + Pydantic engines using `numpy`, `pandas`, `scikit-learn`, `shap`, `torch`, `networkx`, `langchain-text-splitters`, `sentence-transformers`, `faiss-cpu`, and `pymupdf` (`fitz`). When `PYTHON_AI_BACKEND_URL` is set, Express delegates supported Search/ML/DL calls to FastAPI with automatic TypeScript fallback.

## Running Locally

### 1. Primary Node/Vite Application
```bash
npm install
npm run dev
```

Set `GEMINI_API_KEY` in your environment or AI Studio Secrets panel. Optional variables documented in `.env.example`:
- `PYTHON_AI_BACKEND_URL` (e.g., `http://127.0.0.1:8001`)
- `OLLAMA_BASE_URL` (e.g., `http://127.0.0.1:11434`) and `OLLAMA_MODEL`

### 2. Optional Python FastAPI Microservice
```bash
cd python_backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8001 --reload
```

## Running Tests & Verification

```bash
npm run lint
npm run build
npx tsx --test tests/*.test.ts
npx eslint firestore.rules
```

For the Python microservice:
```bash
cd python_backend
pytest tests/test_algorithms.py
```
