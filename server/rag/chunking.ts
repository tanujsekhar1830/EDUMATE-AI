import crypto from 'crypto';
import { ChunkingStrategy } from '../types.js';
import { ExtractedPageBlock } from './documentParser.js';

export interface TextChunkDraft {
  id: string;
  documentId: string;
  documentName: string;
  chunkIndex: number;
  pageNumber: number;
  sectionName: string;
  content: string;
}

function splitFixed(text: string, size: number, overlap: number): string[] {
  const chunks: string[] = [];
  const step = Math.max(100, size - overlap);
  let start = 0;
  while (start < text.length) {
    const slice = text.slice(start, start + size).trim();
    if (slice.length > 0) chunks.push(slice);
    if (start + size >= text.length) break;
    start += step;
  }
  return chunks;
}

function splitRecursive(text: string, size: number, overlap: number): string[] {
  if (text.length <= size) return [text.trim()].filter(Boolean);

  const separators = ['\n\n', '\n', '. ', '; ', ', ', ' '];
  const segments: string[] = [];

  function recursiveSplit(segment: string, sepIdx: number): string[] {
    if (segment.length <= size || sepIdx >= separators.length) {
      return splitFixed(segment, size, overlap);
    }
    const sep = separators[sepIdx];
    const parts = segment.split(sep);
    if (parts.length <= 1) {
      return recursiveSplit(segment, sepIdx + 1);
    }

    const result: string[] = [];
    let current = '';

    for (const part of parts) {
      const candidate = current ? `${current}${sep}${part}` : part;
      if (candidate.length <= size) {
        current = candidate;
      } else {
        if (current.trim()) result.push(current.trim());
        if (part.length > size) {
          result.push(...recursiveSplit(part, sepIdx + 1));
          current = '';
        } else {
          // Apply overlap tail from previous chunk
          const tail =
            overlap > 0 && current.length > overlap
              ? current.slice(current.length - overlap)
              : '';
          current = tail ? `${tail}${sep}${part}`.trim() : part;
          if (current.length > size) {
            result.push(...recursiveSplit(current, sepIdx + 1));
            current = '';
          }
        }
      }
    }
    if (current.trim()) result.push(current.trim());
    return result;
  }

  segments.push(...recursiveSplit(text, 0));
  return segments.filter((s) => s.length >= 20);
}

export function chunkDocumentBlocks(params: {
  documentId: string;
  documentName: string;
  blocks: ExtractedPageBlock[];
  chunkSize: number;
  chunkOverlap: number;
  strategy: ChunkingStrategy;
}): TextChunkDraft[] {
  const safeSize = Math.max(200, Math.min(2500, params.chunkSize));
  const safeOverlap = Math.max(0, Math.min(safeSize - 50, params.chunkOverlap));

  const drafts: TextChunkDraft[] = [];
  let chunkIndex = 0;

  if (params.strategy === 'fixed') {
    // Keep page boundary integrity so page numbers remain exact
    for (const block of params.blocks) {
      const pieces = splitFixed(block.text, safeSize, safeOverlap);
      for (const content of pieces) {
        drafts.push({
          id: crypto.randomUUID(),
          documentId: params.documentId,
          documentName: params.documentName,
          chunkIndex: chunkIndex++,
          pageNumber: block.pageNumber,
          sectionName: block.sectionName,
          content,
        });
      }
    }
    return drafts;
  }

  // Both 'section_aware' and 'recursive' preserve block page & section metadata cleanly
  for (const block of params.blocks) {
    const pieces = splitRecursive(block.text, safeSize, safeOverlap);
    for (const content of pieces) {
      const contextualContent =
        params.strategy === 'section_aware' &&
        !content.toLowerCase().includes(block.sectionName.toLowerCase())
          ? `[Section: ${block.sectionName}]\n${content}`
          : content;

      drafts.push({
        id: crypto.randomUUID(),
        documentId: params.documentId,
        documentName: params.documentName,
        chunkIndex: chunkIndex++,
        pageNumber: block.pageNumber,
        sectionName: block.sectionName,
        content: contextualContent,
      });
    }
  }

  return drafts;
}
