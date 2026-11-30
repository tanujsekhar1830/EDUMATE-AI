# EduMate AI — Python FastAPI AI Microservice (CSE276)

Optional Python microservice providing `collections.deque`, `heapq`, `networkx`, `numpy`, `pandas`, `scikit-learn`, `shap`, `torch` (PyTorch), `langchain`, `faiss-cpu`, `sentence-transformers`, and `pymupdf` implementations of the CSE276 algorithms.

## Local Setup & Run

```bash
cd python_backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

Then set in the root `.env` (or deployment secret config) and restart the Express server:

```bash
PYTHON_AI_BACKEND_URL="http://127.0.0.1:8001"
```

## Run Unit Tests

```bash
pytest tests/
```
