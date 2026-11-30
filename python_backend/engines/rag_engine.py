from typing import Any, Dict, List
import fitz  # PyMuPDF
from langchain_text_splitters import RecursiveCharacterTextSplitter
import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

_MODEL: SentenceTransformer | None = None


def get_embedding_model() -> SentenceTransformer:
    global _MODEL
    if _MODEL is None:
        _MODEL = SentenceTransformer("all-MiniLM-L6-v2")
    return _MODEL


def extract_pdf_pages(pdf_bytes: bytes) -> List[Dict[str, Any]]:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages: List[Dict[str, Any]] = []
    for idx, page in enumerate(doc):
        text = page.get_text("text").strip()
        if text:
            pages.append({"page": idx + 1, "text": text})
    return pages


def chunk_and_index_documents(texts: List[str], chunk_size: int = 750, chunk_overlap: int = 120) -> Dict[str, Any]:
    splitter = RecursiveCharacterTextSplitter(chunk_size=chunk_size, chunk_overlap=chunk_overlap)
    chunks: List[str] = []
    for t in texts:
        chunks.extend(splitter.split_text(t))

    if not chunks:
        return {"chunks": [], "dimension": 0, "index": None}

    model = get_embedding_model()
    vectors = model.encode(chunks, normalize_embeddings=True).astype("float32")
    index = faiss.IndexFlatIP(vectors.shape[1])
    index.add(vectors)
    return {"chunks": chunks, "dimension": int(vectors.shape[1]), "index": index}


def semantic_search_faiss(chunks: List[str], index: faiss.IndexFlatIP, query: str, top_k: int = 5) -> List[Dict[str, Any]]:
    if not chunks or index is None:
        return []
    model = get_embedding_model()
    q_vec = model.encode([query], normalize_embeddings=True).astype("float32")
    scores, indices = index.search(q_vec, min(top_k, len(chunks)))
    results: List[Dict[str, Any]] = []
    for score, idx in zip(scores[0], indices[0]):
        if idx >= 0:
            results.append({"chunk": chunks[idx], "score": round(float(score), 4)})
    return results
