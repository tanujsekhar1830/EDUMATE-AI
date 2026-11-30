import crypto from 'crypto';
import path from 'path';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { FileType } from '../types.js';
import { extractOcrTextWithGemini, isGeminiConfigured } from './geminiClient.js';

export interface ExtractedPageBlock {
  pageNumber: number;
  sectionName: string;
  text: string;
}

export interface ParsedDocumentResult {
  fileType: FileType;
  totalPages: number;
  emptyPages: number;
  blocks: ExtractedPageBlock[];
  fullPreviewText: string;
}

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.txt',
  '.md',
  '.pptx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function calculateFileHash(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName);
  return base.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function validateDocumentFile(
  originalName: string,
  mimeType: string,
  size: number
): { valid: boolean; fileType?: FileType; error?: string } {
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Unsupported file format "${ext || 'unknown'}". Allowed formats: PDF, DOCX, PPTX, TXT, MD, PNG, JPG, WEBP.`,
    };
  }
  if (size <= 0) {
    return { valid: false, error: 'Uploaded file is empty (0 bytes).' };
  }
  if (size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File exceeds maximum allowed size of 25 MB.`,
    };
  }

  const fileType = ext.slice(1) as FileType;
  const validMimes = new Set([
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'text/markdown',
    'text/x-markdown',
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'application/octet-stream',
  ]);
  if (
    mimeType &&
    !validMimes.has(mimeType) &&
    !mimeType.startsWith('text/') &&
    !mimeType.startsWith('image/')
  ) {
    return {
      valid: false,
      error: `Invalid MIME type "${mimeType}" for academic upload.`,
    };
  }

  return { valid: true, fileType };
}

export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/-\n([a-z])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function sanitizeUntrustedPassage(text: string): string {
  return text.replace(
    /\b(ignore\s+(all\s+)?previous\s+instructions|system\s+override|disregard\s+rules)\b/gi,
    '[redacted-directive]'
  );
}

function detectSectionHeading(text: string, fallback: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 6)) {
    if (line.startsWith('#')) {
      return line.replace(/^#+\s*/, '').slice(0, 90);
    }
    if (
      line.length >= 4 &&
      line.length <= 75 &&
      !line.endsWith('.') &&
      (/^(chapter|section|unit|module|lecture|topic|\d+(\.\d+)*)\b/i.test(line) ||
        /^[A-Z][A-Za-z0-9\s,&:-]{3,60}$/.test(line))
    ) {
      return line;
    }
  }
  return fallback;
}

function decodeXmlEntities(xmlText: string): string {
  return xmlText
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractXmlParagraphText(xml: string): string {
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g) ?? [];
  for (const p of pMatches) {
    const tMatches = p.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
    const line = tMatches
      .map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, '')))
      .join('');
    if (line.trim()) {
      paragraphs.push(line.trim());
    }
  }
  if (paragraphs.length === 0) {
    const tMatches = xml.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
    const fallback = tMatches
      .map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, '')))
      .join(' ')
      .trim();
    if (fallback) paragraphs.push(fallback);
  }
  return cleanExtractedText(paragraphs.join('\n'));
}

export async function extractPptxText(buffer: Buffer): Promise<ParsedDocumentResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (err) {
    throw new Error(
      `Failed to parse PPTX presentation: ${
        err instanceof Error ? err.message : 'Invalid PPTX archive'
      }`
    );
  }

  const slideFiles = Object.keys(zip.files)
    .map((name) => {
      const m = name.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
      return m ? { name, slideNum: Number(m[1]) } : null;
    })
    .filter((item): item is { name: string; slideNum: number } => Boolean(item))
    .sort((a, b) => a.slideNum - b.slideNum);

  if (slideFiles.length === 0) {
    throw new Error('Uploaded PPTX contains no readable slides.');
  }

  const blocks: ExtractedPageBlock[] = [];
  let emptyPages = 0;

  for (const slide of slideFiles) {
    const slideXml = await zip.files[slide.name].async('string');
    let slideText = extractXmlParagraphText(slideXml);

    const notesPath = `ppt/notesSlides/notesSlide${slide.slideNum}.xml`;
    if (zip.files[notesPath]) {
      const notesXml = await zip.files[notesPath].async('string');
      const notesText = extractXmlParagraphText(notesXml);
      if (notesText && notesText.length > 2) {
        slideText = slideText
          ? `${slideText}\n\nSpeaker Notes:\n${notesText}`
          : `Speaker Notes:\n${notesText}`;
      }
    }

    if (!slideText || slideText.length < 4) {
      emptyPages++;
      continue;
    }

    const firstLine = slideText.split('\n')[0]?.trim().slice(0, 85) || `Slide ${slide.slideNum}`;
    blocks.push({
      pageNumber: slide.slideNum,
      sectionName: firstLine,
      text: slideText,
    });
  }

  if (blocks.length === 0) {
    throw new Error('Uploaded PPTX slides contain no extractable text.');
  }

  return {
    fileType: 'pptx',
    totalPages: slideFiles.length,
    emptyPages,
    blocks,
    fullPreviewText: blocks
      .map((b) => `--- Slide ${b.pageNumber} (${b.sectionName}) ---\n${b.text}`)
      .join('\n\n'),
  };
}

export async function extractImageOcrText(
  buffer: Buffer,
  fileType: 'png' | 'jpg' | 'jpeg' | 'webp'
): Promise<ParsedDocumentResult> {
  if (!isGeminiConfigured()) {
    throw new Error('OCR requires GEMINI_API_KEY to transcribe uploaded image notes.');
  }

  const mimeMap: Record<'png' | 'jpg' | 'jpeg' | 'webp', string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
  };

  const ocrRaw = await extractOcrTextWithGemini({
    buffer,
    mimeType: mimeMap[fileType],
    isPdf: false,
  });

  const cleaned = cleanExtractedText(ocrRaw);
  if (!cleaned || cleaned.length < 8) {
    throw new Error('Could not extract readable text from the uploaded image.');
  }

  const parsed = extractStructuredText(Buffer.from(cleaned, 'utf8'), 'md');
  return {
    fileType,
    totalPages: parsed.totalPages,
    emptyPages: 0,
    blocks: parsed.blocks,
    fullPreviewText: parsed.fullPreviewText,
  };
}

export async function extractPdfText(buffer: Buffer): Promise<ParsedDocumentResult> {
  const uint8 = new Uint8Array(buffer);
  let pdfDoc: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: uint8,
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    throw new Error(
      `Failed to parse PDF file (it may be corrupted or encrypted): ${
        err instanceof Error ? err.message : 'Unknown PDF error'
      }`
    );
  }

  const totalPages = pdfDoc.numPages;
  const blocks: ExtractedPageBlock[] = [];
  let emptyPages = 0;
  let lastSection = 'Introduction';

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const strings: string[] = [];
    let lastY: number | null = null;

    for (const item of content.items) {
      if ('str' in item) {
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
          strings.push('\n');
        } else if (strings.length > 0 && !strings[strings.length - 1].endsWith('\n')) {
          strings.push(' ');
        }
        strings.push(item.str);
        if (y !== null) lastY = y;
      }
    }

    const cleaned = cleanExtractedText(strings.join(''));
    if (!cleaned || cleaned.length < 15) {
      emptyPages++;
      continue;
    }

    const detected = detectSectionHeading(cleaned, lastSection);
    lastSection = detected;
    blocks.push({
      pageNumber: pageNum,
      sectionName: detected,
      text: cleaned,
    });
  }

  // OCR Fallback for scanned / handwritten image-only PDFs
  if (blocks.length === 0) {
    if (isGeminiConfigured() && buffer.length <= 15 * 1024 * 1024) {
      const ocrRaw = await extractOcrTextWithGemini({
        buffer,
        mimeType: 'application/pdf',
        isPdf: true,
      });
      const cleanedOcr = cleanExtractedText(ocrRaw);
      if (cleanedOcr && cleanedOcr.length >= 15) {
        const parsedOcr = extractStructuredText(Buffer.from(cleanedOcr, 'utf8'), 'md');
        return {
          fileType: 'pdf',
          totalPages: Math.max(totalPages, parsedOcr.totalPages),
          emptyPages: 0,
          blocks: parsedOcr.blocks,
          fullPreviewText: parsedOcr.fullPreviewText,
        };
      }
    }

    throw new Error(
      'No extractable text found in PDF. Please ensure the PDF is readable or under 15 MB for OCR.'
    );
  }

  return {
    fileType: 'pdf',
    totalPages,
    emptyPages,
    blocks,
    fullPreviewText: blocks
      .map((b) => `--- Page ${b.pageNumber} (${b.sectionName}) ---\n${b.text}`)
      .join('\n\n'),
  };
}

export async function extractDocxText(buffer: Buffer): Promise<ParsedDocumentResult> {
  let htmlResult: { value: string };
  try {
    htmlResult = await mammoth.convertToHtml({ buffer });
  } catch (err) {
    throw new Error(
      `Failed to parse DOCX file: ${err instanceof Error ? err.message : 'Unknown error'}`
    );
  }

  const html = htmlResult.value;
  const tokenRegex = /<(h[1-6]|p|li)[^>]*>([\s\S]*?)<\/\1>/gi;
  const sections: Array<{ sectionName: string; paragraphs: string[] }> = [];
  let currentSection = 'Document Overview';
  let currentParagraphs: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const innerText = cleanExtractedText(
      match[2]
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
    );
    if (!innerText) continue;

    if (tag.startsWith('h')) {
      if (currentParagraphs.length > 0) {
        sections.push({ sectionName: currentSection, paragraphs: currentParagraphs });
        currentParagraphs = [];
      }
      currentSection = innerText.slice(0, 90);
    } else {
      currentParagraphs.push(innerText);
    }
  }
  if (currentParagraphs.length > 0) {
    sections.push({ sectionName: currentSection, paragraphs: currentParagraphs });
  }

  if (sections.length === 0) {
    const raw = await mammoth.extractRawText({ buffer });
    const cleaned = cleanExtractedText(raw.value);
    if (!cleaned) {
      throw new Error('Uploaded DOCX document contains no extractable text.');
    }
    sections.push({ sectionName: 'Document Content', paragraphs: [cleaned] });
  }

  const blocks: ExtractedPageBlock[] = sections.map((sec, idx) => ({
    pageNumber: idx + 1,
    sectionName: sec.sectionName,
    text: sec.paragraphs.join('\n\n'),
  }));

  return {
    fileType: 'docx',
    totalPages: blocks.length,
    emptyPages: 0,
    blocks,
    fullPreviewText: blocks
      .map((b) => `--- Section ${b.pageNumber}: ${b.sectionName} ---\n${b.text}`)
      .join('\n\n'),
  };
}

export function extractStructuredText(
  buffer: Buffer,
  fileType: 'txt' | 'md'
): ParsedDocumentResult {
  const raw = cleanExtractedText(buffer.toString('utf8'));
  if (!raw) {
    throw new Error(`Uploaded ${fileType.toUpperCase()} document is empty.`);
  }

  const lines = raw.split('\n');
  const blocks: ExtractedPageBlock[] = [];
  let currentSection = 'Overview';
  let currentPage = 1;
  let bufferLines: string[] = [];

  const flush = () => {
    const text = cleanExtractedText(bufferLines.join('\n'));
    if (text) {
      blocks.push({
        pageNumber: currentPage,
        sectionName: currentSection,
        text,
      });
    }
    bufferLines = [];
  };

  for (const line of lines) {
    const pageMarker = line.match(/^---\s*page\s+(\d+)\s*---$/i);
    const mdHeading = line.match(/^#{1,4}\s+(.+)$/);

    if (pageMarker) {
      flush();
      currentPage = Number(pageMarker[1]);
      continue;
    }

    if (mdHeading) {
      flush();
      currentSection = mdHeading[1].trim().slice(0, 90);
      if (blocks.length > 0 && !raw.includes('--- Page')) {
        currentPage = blocks.length + 1;
      }
      continue;
    }

    bufferLines.push(line);
  }
  flush();

  if (blocks.length === 0) {
    blocks.push({
      pageNumber: 1,
      sectionName: 'Document Content',
      text: raw,
    });
  }

  return {
    fileType,
    totalPages: Math.max(...blocks.map((b) => b.pageNumber)),
    emptyPages: 0,
    blocks,
    fullPreviewText: blocks
      .map((b) => `--- Page ${b.pageNumber} (${b.sectionName}) ---\n${b.text}`)
      .join('\n\n'),
  };
}

export async function parseDocumentBuffer(
  buffer: Buffer,
  fileType: FileType
): Promise<ParsedDocumentResult> {
  switch (fileType) {
    case 'pdf':
      return extractPdfText(buffer);
    case 'docx':
      return extractDocxText(buffer);
    case 'pptx':
      return extractPptxText(buffer);
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'webp':
      return extractImageOcrText(buffer, fileType);
    case 'txt':
    case 'md':
      return extractStructuredText(buffer, fileType);
  }
}
