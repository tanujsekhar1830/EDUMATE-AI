import { getAllChunks } from '../db/database.js';
import { DocumentChunkRecord } from '../types.js';

export interface RetrievedChunk {
  chunk: DocumentChunkRecord;
  similarity: number;
}

const userVectorCache = new Map<string, DocumentChunkRecord[]>();

export async function loadVectorCache(
  userId: string,
  forceReload = false
): Promise<DocumentChunkRecord[]> {
  if (!userVectorCache.has(userId) || forceReload) {
    const chunks = await getAllChunks(userId);
    userVectorCache.set(userId, chunks);
  }
  return userVectorCache.get(userId) ?? [];
}

export function invalidateVectorCache(userId?: string) {
  if (userId) {
    userVectorCache.delete(userId);
  } else {
    userVectorCache.clear();
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

export async function similaritySearch(params: {
  userId?: string;
  queryEmbedding: number[];
  topK: number;
  similarityThreshold: number;
  customChunks?: DocumentChunkRecord[];
}): Promise<{
  allScored: RetrievedChunk[];
  filtered: RetrievedChunk[];
  topRawScore: number;
}> {
  const chunks =
    params.customChunks ?? (params.userId ? await loadVectorCache(params.userId) : []);
  if (chunks.length === 0) {
    return { allScored: [], filtered: [], topRawScore: 0 };
  }

  const scored: RetrievedChunk[] = chunks.map((chunk) => ({
    chunk,
    similarity: cosineSimilarity(params.queryEmbedding, chunk.embedding),
  }));

  scored.sort((a, b) => b.similarity - a.similarity);

  const topRawScore = scored[0]?.similarity ?? 0;

  const seenText = new Set<string>();
  const filtered: RetrievedChunk[] = [];

  for (const item of scored) {
    if (item.similarity < params.similarityThreshold) continue;
    const normKey = item.chunk.chunk_text
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .slice(0, 180);
    if (seenText.has(normKey)) continue;
    seenText.add(normKey);
    filtered.push(item);
    if (filtered.length >= params.topK) break;
  }

  return {
    allScored: scored.slice(0, params.topK),
    filtered,
    topRawScore,
  };
}
