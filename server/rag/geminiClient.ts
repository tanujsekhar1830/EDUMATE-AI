import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { PromptComparisonResult, PromptTechniqueId } from '../types.js';

let cachedClient: GoogleGenAI | null = null;

export const CONVERSATIONAL_SYSTEM_PROMPT = `You are an intelligent, friendly, and highly capable AI study assistant. Communicate naturally like a knowledgeable human assistant. You can discuss general topics, solve academic problems, summarize documents, explain concepts, write code, and help students prepare for examinations. Adapt your explanations to the user's knowledge level. If the user asks for a short answer, respond concisely. If the user requests a detailed explanation, provide structured and comprehensive information. Understand the context of previous messages. Use clear formatting, examples, tables, and code blocks whenever helpful. Never invent facts, document contents, or references. Acknowledge uncertainty when necessary. Do not restrict yourself to academic conversations. Respond naturally to casual messages, general questions, and creative requests. Your objective is to provide a smooth, intelligent, helpful, and conversational experience similar to ChatGPT.`;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY;
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export function warmGeminiClient(): void {
  if (isGeminiConfigured()) {
    try {
      getGeminiClient();
    } catch {
      // Ignore startup warmup errors; per-request handlers report configuration errors clearly
    }
  }
}

function formatGeminiError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return new Error(
      'The AI service is temporarily experiencing high demand (503). Please try again in a few seconds.'
    );
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return new Error(
      'Rate limit reached (429). Please wait a moment before sending another request.'
    );
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return new Error(
      'Gemini API authentication failed. Please verify your API key in Settings > Secrets.'
    );
  }
  return err instanceof Error ? err : new Error(msg);
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('429') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('ECONNRESET');
      if (!isTransient || attempt === maxAttempts) {
        throw formatGeminiError(err);
      }
      await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt - 1)));
    }
  }
  throw formatGeminiError(lastErr);
}

export async function extractOcrTextWithGemini(params: {
  buffer: Buffer;
  mimeType: string;
  isPdf: boolean;
}): Promise<string> {
  const ai = getGeminiClient();
  const base64 = params.buffer.toString('base64');
  const prompt = params.isPdf
    ? `Transcribe all readable printed and handwritten text from this PDF accurately, page by page.
Start each page with a marker on its own line: "--- Page 1 ---", "--- Page 2 ---", etc.
Preserve headings with Markdown (# / ##), tables in Markdown format, and mathematical formulas in LaTeX ($...$ or $$...$$).
Do NOT invent or summarize content that is not on the pages.`
    : `Perform accurate OCR on this image of academic/handwritten notes or textbook pages.
Transcribe all text verbatim, preserve headings with Markdown (# / ##), format tables as Markdown tables, and transcribe mathematical equations in LaTeX ($...$ or $$...$$).
If there are labeled diagrams, concisely describe the diagram labels in brackets. Do NOT invent missing content.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { data: base64, mimeType: params.mimeType } },
            { text: prompt },
          ],
        },
      ],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (response.text ?? '').trim();
}

export async function generateEmbeddingsBatch(
  texts: string[],
  model = 'gemini-embedding-2'
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const ai = getGeminiClient();

  const vectors: number[][] = new Array(texts.length);
  const concurrency = 5;

  for (let i = 0; i < texts.length; i += concurrency) {
    const slice = texts.slice(i, i + concurrency);
    const results = await withRetry(() =>
      Promise.all(
        slice.map((text) =>
          ai.models.embedContent({
            model,
            contents: text,
          })
        )
      )
    );

    for (let j = 0; j < results.length; j++) {
      const emb = results[j].embeddings?.[0];
      if (!emb?.values || emb.values.length === 0) {
        throw new Error('Embedding service returned an empty vector.');
      }
      vectors[i + j] = normalizeVector(emb.values);
    }
  }

  return vectors;
}

const queryEmbeddingCache = new Map<string, number[]>();
const MAX_QUERY_EMBEDDING_CACHE = 250;

export async function generateQueryEmbedding(
  query: string,
  model = 'gemini-embedding-2'
): Promise<number[]> {
  const key = `${model}::${query.trim().toLowerCase()}`;
  const cached = queryEmbeddingCache.get(key);
  if (cached) {
    // Refresh insertion order for LRU
    queryEmbeddingCache.delete(key);
    queryEmbeddingCache.set(key, cached);
    return cached;
  }

  const [vec] = await generateEmbeddingsBatch([query], model);
  if (queryEmbeddingCache.size >= MAX_QUERY_EMBEDDING_CACHE) {
    const oldest = queryEmbeddingCache.keys().next().value;
    if (oldest) queryEmbeddingCache.delete(oldest);
  }
  queryEmbeddingCache.set(key, vec);
  return vec;
}

export function normalizeVector(vec: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) {
    norm += vec[i] * vec[i];
  }
  const mag = Math.sqrt(norm);
  if (mag === 0) return vec;
  return vec.map((v) => v / mag);
}

export interface ConversationTurnInput {
  role: 'user' | 'model';
  text: string;
}

function getFastThinkingLevel(model: string): ThinkingLevel {
  return model === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
}

export async function streamConversationalAnswer(params: {
  model: string;
  systemInstruction: string;
  contents: ConversationTurnInput[];
  signal?: AbortSignal;
  onChunk: (deltaText: string) => void;
}): Promise<string> {
  const ai = getGeminiClient();
  const targetModel = params.model || 'gemini-4-hydrogen';
  const formattedContents = params.contents.map((c) => ({
    role: c.role,
    parts: [{ text: c.text }],
  }));

  let fullText = '';
  try {
    const stream = await withRetry(() =>
      ai.models.generateContentStream({
        model: targetModel,
        contents: formattedContents,
        config: {
          systemInstruction: params.systemInstruction,
          thinkingConfig: { thinkingLevel: getFastThinkingLevel(targetModel) },
        },
      })
    );

    for await (const chunk of stream) {
      if (params.signal?.aborted) {
        break;
      }
      const text = chunk.text ?? '';
      if (text) {
        fullText += text;
        params.onChunk(text);
      }
    }
  } catch (err) {
    if (params.signal?.aborted && fullText.trim()) {
      return fullText;
    }
    throw formatGeminiError(err);
  }

  return fullText;
}

export interface GroundedModelOutput {
  answer: string;
  is_answerable: boolean;
  confidence: 'high' | 'medium' | 'low' | 'refused';
  cited_chunk_ids: string[];
}

export async function generateGroundedAnswer(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
}): Promise<GroundedModelOutput> {
  const ai = getGeminiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-4-hydrogen',
      contents: params.userPrompt,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description:
                'Student-friendly academic answer strictly grounded in the retrieved passages, or the mandatory refusal message.',
            },
            is_answerable: {
              type: Type.BOOLEAN,
              description:
                'True ONLY if the retrieved course passages contain sufficient information to answer the question accurately.',
            },
            confidence: {
              type: Type.STRING,
              description: 'One of: high, medium, low, refused',
            },
            cited_chunk_ids: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                'Exact chunk IDs from the provided context blocks that directly support the answer. Empty array if refused.',
            },
          },
          required: ['answer', 'is_answerable', 'confidence', 'cited_chunk_ids'],
        },
      },
    })
  );

  const raw = (response.text ?? '').trim();
  if (!raw) {
    throw new Error('Model returned an empty response.');
  }

  const parsed = JSON.parse(raw) as Partial<GroundedModelOutput>;
  const confidenceVal =
    parsed.confidence === 'high' ||
    parsed.confidence === 'medium' ||
    parsed.confidence === 'low' ||
    parsed.confidence === 'refused'
      ? parsed.confidence
      : parsed.is_answerable
        ? 'medium'
        : 'refused';

  return {
    answer: String(parsed.answer ?? ''),
    is_answerable: Boolean(parsed.is_answerable),
    confidence: confidenceVal,
    cited_chunk_ids: Array.isArray(parsed.cited_chunk_ids)
      ? parsed.cited_chunk_ids.map(String)
      : [],
  };
}

export async function generateSuggestedQuestionsFromContext(
  contextSnippets: Array<{ documentName: string; section: string; text: string }>,
  model = 'gemini-4-hydrogen'
): Promise<string[]> {
  if (contextSnippets.length === 0) return [];
  const ai = getGeminiClient();
  const joined = contextSnippets
    .slice(0, 8)
    .map(
      (s, i) =>
        `[Excerpt ${i + 1} - ${s.documentName} (${s.section})]\n${s.text.slice(0, 450)}`
    )
    .join('\n\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model,
      contents: `Based strictly on these uploaded course excerpts, generate 4 concise, insightful academic study questions that a student can answer directly from these materials.\n\n${joined}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
    })
  );

  const raw = (response.text ?? '[]').trim();
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed.slice(0, 4).map(String) : [];
}

export interface ExtractedMemoryFact {
  fact_type: 'profile' | 'goal' | 'preference' | 'study_fact';
  key_topic: string;
  fact: string;
}

export interface OpenTutorOutput {
  answer: string;
  detected_topic: string;
  detected_domain: string;
  detected_language: string;
  cited_chunk_ids: string[];
  memory_facts: ExtractedMemoryFact[];
}

export interface TurnAnalysisOutput {
  detected_topic: string;
  detected_domain: string;
  detected_language: string;
  is_academic: boolean;
  session_title: string;
  memory_facts: ExtractedMemoryFact[];
}

export async function analyzeConversationTurn(params: {
  userMessage: string;
  assistantAnswer: string;
  extractMemory: boolean;
  needTitle: boolean;
  model?: string;
}): Promise<TurnAnalysisOutput> {
  const ai = getGeminiClient();
  try {
    const response = await ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Analyze this conversation turn and extract compact metadata.
User message: "${params.userMessage.slice(0, 800)}"
Assistant reply: "${params.assistantAnswer.slice(0, 800)}"`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detected_topic: {
              type: Type.STRING,
              description:
                'Short 2-5 word academic concept (or "General Chat" if casual greeting/chit-chat).',
            },
            detected_domain: {
              type: Type.STRING,
              description: 'Broad domain like Operating Systems, Mathematics, Programming, or General.',
            },
            detected_language: {
              type: Type.STRING,
              description: 'Language used (e.g. English, Hindi, Telugu).',
            },
            is_academic: {
              type: Type.BOOLEAN,
              description: 'True if the user asked an academic/study/coding/document question, false if casual chat.',
            },
            session_title: {
              type: Type.STRING,
              description: params.needTitle
                ? 'Concise 2-5 word ChatGPT-style title summarizing this conversation.'
                : 'Short 2-4 word title.',
            },
            memory_facts: {
              type: Type.ARRAY,
              description: params.extractMemory
                ? 'Durable personal details, names, exam dates, goals, or preferences explicitly shared by the user. Empty array if none.'
                : 'Always return [] because memory extraction is disabled.',
              items: {
                type: Type.OBJECT,
                properties: {
                  fact_type: { type: Type.STRING },
                  key_topic: { type: Type.STRING },
                  fact: { type: Type.STRING },
                },
                required: ['fact_type', 'key_topic', 'fact'],
              },
            },
          },
          required: [
            'detected_topic',
            'detected_domain',
            'detected_language',
            'is_academic',
            'session_title',
            'memory_facts',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<TurnAnalysisOutput>;
    return {
      detected_topic: String(parsed.detected_topic || 'General Chat').slice(0, 80),
      detected_domain: String(parsed.detected_domain || 'General').slice(0, 48),
      detected_language: String(parsed.detected_language || 'English').slice(0, 40),
      is_academic: Boolean(parsed.is_academic),
      session_title: String(parsed.session_title || params.userMessage.slice(0, 40)).slice(0, 64),
      memory_facts:
        params.extractMemory && Array.isArray(parsed.memory_facts)
          ? parsed.memory_facts
              .filter((m) => m && typeof m.fact === 'string' && m.fact.trim().length > 0)
              .map((m) => ({
                fact_type:
                  m.fact_type === 'profile' ||
                  m.fact_type === 'goal' ||
                  m.fact_type === 'preference' ||
                  m.fact_type === 'study_fact'
                    ? m.fact_type
                    : 'study_fact',
                key_topic: String(m.key_topic || 'Study Note'),
                fact: String(m.fact).trim(),
              }))
          : [],
    };
  } catch {
    return {
      detected_topic: 'Study Session',
      detected_domain: 'General',
      detected_language: 'English',
      is_academic: params.userMessage.length > 18,
      session_title: params.userMessage.trim().slice(0, 44) || 'New Chat',
      memory_facts: [],
    };
  }
}

export async function generateOpenTutorAnswer(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
}): Promise<OpenTutorOutput> {
  const ai = getGeminiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: params.userPrompt,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description: 'Helpful, clear conversational or academic answer.',
            },
            detected_topic: {
              type: Type.STRING,
              description:
                'Short 2-5 word academic concept or topic title (or "General Chat" if casual greeting/memory recall).',
            },
            detected_domain: {
              type: Type.STRING,
              description:
                'Broad academic domain (e.g., Operating Systems, Databases, Mathematics, General).',
            },
            detected_language: {
              type: Type.STRING,
              description: 'Language name of the response (e.g., English, Hindi, Telugu).',
            },
            cited_chunk_ids: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                'Optional CHUNK_IDs from uploaded course passages if used; empty array if general knowledge.',
            },
            memory_facts: {
              type: Type.ARRAY,
              description:
                'Extract durable facts, names, exam dates, study goals, or preferences explicitly stated by the student. Return [] if none stated.',
              items: {
                type: Type.OBJECT,
                properties: {
                  fact_type: {
                    type: Type.STRING,
                    description: 'One of: profile, goal, preference, study_fact',
                  },
                  key_topic: {
                    type: Type.STRING,
                    description: 'Short label like Student Profile, Exam Date, Study Goal.',
                  },
                  fact: {
                    type: Type.STRING,
                    description: 'Concise factual statement remembering what the student shared.',
                  },
                },
                required: ['fact_type', 'key_topic', 'fact'],
              },
            },
          },
          required: [
            'answer',
            'detected_topic',
            'detected_domain',
            'detected_language',
            'cited_chunk_ids',
            'memory_facts',
          ],
        },
      },
    })
  );

  const raw = (response.text ?? '').trim();
  if (!raw) {
    throw new Error('Model returned an empty response.');
  }

  const parsed = JSON.parse(raw) as Partial<OpenTutorOutput>;
  return {
    answer: String(parsed.answer ?? ''),
    detected_topic: String(parsed.detected_topic ?? 'General Study'),
    detected_domain: String(parsed.detected_domain ?? 'General'),
    detected_language: String(parsed.detected_language ?? 'English'),
    cited_chunk_ids: Array.isArray(parsed.cited_chunk_ids)
      ? parsed.cited_chunk_ids.map(String)
      : [],
    memory_facts: Array.isArray(parsed.memory_facts)
      ? parsed.memory_facts
          .filter((m) => m && typeof m.fact === 'string' && m.fact.trim().length > 0)
          .map((m) => ({
            fact_type:
              m.fact_type === 'profile' ||
              m.fact_type === 'goal' ||
              m.fact_type === 'preference' ||
              m.fact_type === 'study_fact'
                ? m.fact_type
                : 'study_fact',
            key_topic: String(m.key_topic || 'Study Note'),
            fact: String(m.fact).trim(),
          }))
      : [],
  };
}

export interface GroundedVideoLecture {
  title: string;
  url: string;
  source: string;
  varkTip: string;
}

const VARK_VIDEO_GUIDANCE: Record<string, string> = {
  visual: 'animated explanations, diagrams, flowcharts, and visual walkthroughs',
  auditory: 'spoken university lectures, verbal explanations, and discussion-style talks',
  reading: 'structured tutorial lectures with slides, notes, and text summaries',
  kinesthetic: 'hands-on coding/lab demonstrations, worked examples, and interactive builds',
  balanced: 'clear conceptual video lectures with examples and visual diagrams',
};

function buildPlatformSearchUrl(platform: string, query: string): string {
  const q = encodeURIComponent(query);
  const p = platform.toLowerCase();
  if (p.includes('khan')) {
    return `https://www.khanacademy.org/search?page_search_query=${q}`;
  }
  if (p.includes('mit') || p.includes('ocw')) {
    return `https://ocw.mit.edu/search/?q=${q}`;
  }
  if (p.includes('coursera')) {
    return `https://www.coursera.org/search?query=${q}`;
  }
  if (p.includes('nptel')) {
    const nptelQuery = /\bnptel\b/i.test(query) ? query : `NPTEL ${query}`;
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(nptelQuery)}`;
  }
  return `https://www.youtube.com/results?search_query=${q}`;
}

export async function findVideoLecturesForTopic(params: {
  topic: string;
  language: string;
  varkStyle: string;
  model?: string;
}): Promise<GroundedVideoLecture[]> {
  const cleanTopic = params.topic.trim();
  if (
    !cleanTopic ||
    cleanTopic.length < 3 ||
    /^(hi|hello|hey|thanks|thank you|ok|okay|bye|general chat|how are you|good morning|good evening|who are you|what can you do)$/i.test(
      cleanTopic.replace(/[?!.]+$/, '')
    )
  ) {
    return [];
  }

  const ai = getGeminiClient();
  const langNote =
    params.language && params.language !== 'Auto-detect'
      ? `in ${params.language} (or with clear subtitles if unavailable)`
      : '';
  const styleDesc = VARK_VIDEO_GUIDANCE[params.varkStyle] ?? VARK_VIDEO_GUIDANCE.balanced;

  const tipByStyle: Record<string, string> = {
    visual: 'Focus on the diagrams, spatial flows, and whiteboard visuals.',
    auditory: 'Listen through once at 1x speed and summarize the core argument aloud.',
    reading: 'Pause to write structured notes and key definitions from the slides.',
    kinesthetic: 'Follow along hands-on by pausing to replicate each example step.',
    balanced: 'Watch actively with brief notes and pause to test yourself on examples.',
  };

  try {
    const searchPrompt = `Search the web for 3 to 4 reputable educational video lectures (on YouTube, MIT OpenCourseWare, Khan Academy, NPTEL, Coursera, or 3Blue1Brown) about "${cleanTopic}" ${langNote}. Prioritize ${styleDesc}. List each video lecture and briefly describe what it covers.`;

    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: searchPrompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Video search timeout')), 2600)
      ),
    ]);

    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(chunks) && chunks.length > 0) {
      const seenUrls = new Set<string>();
      const groundedLectures: GroundedVideoLecture[] = [];

      const detectSource = (uri: string, title: string): string => {
        const combined = `${uri} ${title}`.toLowerCase();
        if (combined.includes('youtube') || combined.includes('youtu.be')) return 'YouTube';
        if (combined.includes('khanacademy') || combined.includes('khan academy')) return 'Khan Academy';
        if (combined.includes('mit.edu') || combined.includes('ocw')) return 'MIT OpenCourseWare';
        if (combined.includes('nptel')) return 'NPTEL';
        if (combined.includes('coursera')) return 'Coursera';
        if (combined.includes('edx.org')) return 'edX';
        if (combined.includes('3blue1brown')) return '3Blue1Brown';
        try {
          const hostname = new URL(uri).hostname.replace(/^www\./, '');
          if (!hostname.includes('vertexaisearch.cloud.google.com')) {
            return hostname;
          }
        } catch {
          // ignore
        }
        return title && title.length <= 40 ? title : 'Video Lecture';
      };

      for (const chunk of chunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } }).web;
        if (!web?.uri || seenUrls.has(web.uri)) continue;
        seenUrls.add(web.uri);

        const rawTitle = (web.title || '').trim();
        const source = detectSource(web.uri, rawTitle);
        const displayTitle =
          rawTitle && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawTitle)
            ? rawTitle.slice(0, 120)
            : `${cleanTopic} — ${source} Lecture`.slice(0, 120);

        groundedLectures.push({
          title: displayTitle,
          url: web.uri,
          source,
          varkTip: tipByStyle[params.varkStyle] ?? tipByStyle.balanced,
        });

        if (groundedLectures.length >= 4) break;
      }

      if (groundedLectures.length > 0) {
        return groundedLectures;
      }
    }
  } catch {
    // Fallback below
  }

  try {
    const curatedResp = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Recommend 3 distinct, high-value video lecture searches for a student studying "${cleanTopic}" ${langNote}.
Tailor the recommendations to the ${params.varkStyle.toUpperCase()} VARK learning preference (${styleDesc}).
Use diverse reputable platforms from: YouTube, MIT OpenCourseWare, Khan Academy, NPTEL, Coursera.
Never invent direct video watch URLs; instead provide a precise search_query that finds the exact lecture style.`,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Clear lecture card title including topic angle or notable channel/course.',
                },
                platform: {
                  type: Type.STRING,
                  description: 'One of: YouTube, MIT OpenCourseWare, Khan Academy, NPTEL, Coursera',
                },
                search_query: {
                  type: Type.STRING,
                  description: 'Precise search query in the target language to open the best lectures.',
                },
                vark_tip: {
                  type: Type.STRING,
                  description: 'One-sentence study tip tailored to this VARK learning style while watching.',
                },
              },
              required: ['title', 'platform', 'search_query', 'vark_tip'],
            },
          },
        },
      })
    );

    const parsed = JSON.parse((curatedResp.text ?? '[]').trim()) as Array<{
      title?: string;
      platform?: string;
      search_query?: string;
      vark_tip?: string;
    }>;

    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item) => item.title && item.search_query)
      .slice(0, 4)
      .map((item) => {
        const platform = (item.platform || 'YouTube').trim();
        return {
          title: String(item.title).slice(0, 120),
          url: buildPlatformSearchUrl(platform, String(item.search_query)),
          source: `${platform} Search`,
          varkTip: String(item.vark_tip || tipByStyle[params.varkStyle] || tipByStyle.balanced).slice(0, 160),
        };
      });
  } catch {
    return [];
  }
}

export async function generateMemoryRecallAnswer(params: {
  question: string;
  memoryContext: string;
  languageDirective: string;
  model?: string;
}): Promise<string> {
  const ai = getGeminiClient();
  const targetModel = params.model || 'gemini-3.1-flash-lite';
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: targetModel,
      contents: `Saved Conversation Memory & Prior Study Turns:\n${params.memoryContext}\n\nStudent Question: ${params.question}`,
      config: {
        systemInstruction: `You are EduMate AI recalling verified conversation history for the student.
- ${params.languageDirective}
- Answer strictly using ONLY the saved conversation memory and prior turns provided below.
- Be specific, warm, and accurate (quote names, dates, topics, or goals exactly as remembered).
- If the requested detail is NOT present in the provided conversation logs/memories, clearly state that you don't have that detail recorded yet.`,
        thinkingConfig: { thinkingLevel: getFastThinkingLevel(targetModel) },
      },
    })
  );
  return (response.text ?? '').trim();
}

export async function streamMemoryRecallAnswer(params: {
  question: string;
  memoryContext: string;
  languageDirective: string;
  model?: string;
  signal?: AbortSignal;
  onChunk: (deltaText: string) => void;
}): Promise<string> {
  return streamConversationalAnswer({
    model: params.model || 'gemini-3.1-flash-lite',
    systemInstruction: `You are EduMate AI recalling verified conversation history for the student.
- ${params.languageDirective}
- Answer strictly using ONLY the saved conversation memory and prior turns provided below.
- Be specific, warm, and accurate (quote names, dates, topics, or goals exactly as remembered).
- If the requested detail is NOT present in the provided conversation logs/memories, clearly state that you don't have that detail recorded yet.`,
    contents: [
      {
        role: 'user',
        text: `Saved Conversation Memory & Prior Study Turns:\n${params.memoryContext}\n\nStudent Question: ${params.question}`,
      },
    ],
    signal: params.signal,
    onChunk: params.onChunk,
  });
}

export async function generateKnowledgeGraphFromContext(params: {
  existingTopics: string[];
  docExcerpts: Array<{ documentName: string; section: string; text: string }>;
  model?: string;
}): Promise<{
  nodes: Array<{ label: string; domain: string; initialScore: number }>;
  edges: Array<{ source: string; target: string; relation: string }>;
}> {
  const ai = getGeminiClient();
  const excerptBlock = params.docExcerpts
    .slice(0, 10)
    .map((d, i) => `[${i + 1}] ${d.documentName} (${d.section}): ${d.text.slice(0, 350)}`)
    .join('\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Analyze these studied topics and course excerpts to construct a structured academic Knowledge Graph (6 to 12 key concepts and directed prerequisite/relationship edges).

Studied Topics So Far:
${params.existingTopics.length > 0 ? params.existingTopics.join(', ') : 'None yet'}

Course Document Excerpts:
${excerptBlock || 'No documents uploaded yet; organize around the studied topics above.'}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nodes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  domain: { type: Type.STRING },
                  initialScore: { type: Type.NUMBER },
                },
                required: ['label', 'domain', 'initialScore'],
              },
            },
            edges: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  source: { type: Type.STRING },
                  target: { type: Type.STRING },
                  relation: {
                    type: Type.STRING,
                    description: 'Short relation like prerequisite_of, part_of, uses, contrasts_with, applies_to',
                  },
                },
                required: ['source', 'target', 'relation'],
              },
            },
          },
          required: ['nodes', 'edges'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    nodes?: Array<{ label?: string; domain?: string; initialScore?: number }>;
    edges?: Array<{ source?: string; target?: string; relation?: string }>;
  };

  return {
    nodes: Array.isArray(parsed.nodes)
      ? parsed.nodes
          .filter((n) => n.label)
          .map((n) => ({
            label: String(n.label).trim().slice(0, 80),
            domain: String(n.domain || 'General').trim().slice(0, 48),
            initialScore: Math.max(10, Math.min(85, Math.round(Number(n.initialScore ?? 25)))),
          }))
      : [],
    edges: Array.isArray(parsed.edges)
      ? parsed.edges
          .filter((e) => e.source && e.target)
          .map((e) => ({
            source: String(e.source).trim(),
            target: String(e.target).trim(),
            relation: String(e.relation || 'relates_to').trim().slice(0, 40),
          }))
      : [],
  };
}

export async function generateQuizQuestions(params: {
  topic: string;
  difficulty: string;
  count: number;
  language: string;
  contextText?: string;
  model?: string;
}): Promise<
  Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>
> {
  const ai = getGeminiClient();
  const langNote =
    params.language && params.language !== 'Auto-detect'
      ? `Write all questions, options, and explanations in ${params.language}.`
      : 'Write in the same language as the topic (default English).';

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Create ${params.count} high-quality ${params.difficulty}-level multiple-choice questions on "${params.topic}".
${langNote}
Each question must have exactly 4 plausible options (no "All of the above"), a 0-based correctIndex (0..3), and a crisp educational explanation.
${params.contextText ? `\nCourse Reference Material:\n${params.contextText}` : ''}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
            },
            required: ['question', 'options', 'correctIndex', 'explanation'],
          },
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '[]').trim());
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((q) => q && typeof q.question === 'string' && Array.isArray(q.options) && q.options.length >= 2)
    .map((q) => ({
      question: String(q.question),
      options: q.options.slice(0, 4).map(String),
      correctIndex: Math.max(0, Math.min(q.options.length - 1, Number(q.correctIndex ?? 0))),
      explanation: String(q.explanation ?? ''),
    }));
}

export async function generateFlashcards(params: {
  topic: string;
  count: number;
  language: string;
  contextText?: string;
  model?: string;
}): Promise<Array<{ front: string; back: string; hint: string }>> {
  const ai = getGeminiClient();
  const langNote =
    params.language && params.language !== 'Auto-detect'
      ? `Write in ${params.language}.`
      : 'Write in the topic language (default English).';

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Create ${params.count} active-recall study flashcards for "${params.topic}".
${langNote}
Front should be a focused prompt/question, Back should be a clear concise answer, and Hint should be a brief memory cue.
${params.contextText ? `\nCourse Reference Material:\n${params.contextText}` : ''}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING },
              hint: { type: Type.STRING },
            },
            required: ['front', 'back', 'hint'],
          },
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '[]').trim());
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((c) => c && c.front && c.back)
    .map((c) => ({
      front: String(c.front),
      back: String(c.back),
      hint: String(c.hint ?? ''),
    }));
}

export async function generateStudyPlan(params: {
  goal: string;
  days: number;
  weakTopics: string[];
  recentTopics: string[];
  model?: string;
}): Promise<{
  goal: string;
  overview: string;
  days: Array<{
    day: number;
    focusTopic: string;
    varkActivity: string;
    durationMinutes: number;
    checkpoint: string;
  }>;
}> {
  const ai = getGeminiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Build a focused ${params.days}-day VARK-balanced study plan for the goal: "${params.goal}".
Concepts needing mastery: ${params.weakTopics.length > 0 ? weakTopicsText(params.weakTopics) : 'None specified'}
Recently studied topics: ${params.recentTopics.length > 0 ? params.recentTopics.join(', ') : 'None yet'}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            goal: { type: Type.STRING },
            overview: { type: Type.STRING },
            days: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  day: { type: Type.INTEGER },
                  focusTopic: { type: Type.STRING },
                  varkActivity: { type: Type.STRING },
                  durationMinutes: { type: Type.INTEGER },
                  checkpoint: { type: Type.STRING },
                },
                required: ['day', 'focusTopic', 'varkActivity', 'durationMinutes', 'checkpoint'],
              },
            },
          },
          required: ['goal', 'overview', 'days'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    goal?: string;
    overview?: string;
    days?: Array<{
      day?: number;
      focusTopic?: string;
      varkActivity?: string;
      durationMinutes?: number;
      checkpoint?: string;
    }>;
  };

  return {
    goal: String(parsed.goal || params.goal),
    overview: String(parsed.overview || ''),
    days: Array.isArray(parsed.days)
      ? parsed.days.map((d, i) => ({
          day: Number(d.day ?? i + 1),
          focusTopic: String(d.focusTopic ?? 'Core Review'),
          varkActivity: String(d.varkActivity ?? 'Visual & Practice Exercise'),
          durationMinutes: Math.max(15, Math.min(240, Number(d.durationMinutes ?? 45))),
          checkpoint: String(d.checkpoint ?? 'Complete quick self-test'),
        }))
      : [],
  };
}

function weakTopicsText(items: string[]): string {
  return items.slice(0, 12).join(', ');
}

export async function generateStructuredSummary(params: {
  title: string;
  sourceContent: string;
  language?: string;
  model?: string;
}) {
  const ai = getGeminiClient();
  const langNote =
    params.language && params.language !== 'Auto-detect'
      ? `Write the entire summary in ${params.language}.`
      : 'Write in the same language as the source material (default English).';

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Generate a comprehensive, study-ready structured summary for "${params.title}".
${langNote}
Strictly base facts, formulas, definitions, and concepts on the provided content—never fabricate ungrounded details.
Include:
- tldr: crisp 2-sentence overview
- keyConcepts: 5-8 essential concepts
- definitions: key terms and concise definitions
- formulas: important formulas or rules (in LaTeX or clean code notation, [] if none)
- comparisonTableMarkdown: a Markdown comparison table contrasting core concepts/methods in the material ("" if inapplicable)
- examQuestions: 4 high-yield exam/viva revision questions
- podcastScript: a 90-second engaging spoken explanation suitable for audio playback
- mermaidDiagram: a valid Mermaid flowchart TD diagram mapping the core concepts (use quoted labels like A["Concept"] --> B["Next Concept"])
- markdownSummary: clean full revision notes document with headings, definitions, keywords, and takeaways.

Source Content:
${params.sourceContent.slice(0, 24000)}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            tldr: { type: Type.STRING },
            keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            definitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                },
                required: ['term', 'definition'],
              },
            },
            formulas: { type: Type.ARRAY, items: { type: Type.STRING } },
            comparisonTableMarkdown: { type: Type.STRING },
            examQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            podcastScript: { type: Type.STRING },
            mermaidDiagram: { type: Type.STRING },
            markdownSummary: { type: Type.STRING },
          },
          required: [
            'title',
            'tldr',
            'keyConcepts',
            'definitions',
            'formulas',
            'comparisonTableMarkdown',
            'examQuestions',
            'podcastScript',
            'mermaidDiagram',
            'markdownSummary',
          ],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
  return {
    title: String(parsed.title || params.title),
    tldr: String(parsed.tldr || ''),
    keyConcepts: Array.isArray(parsed.keyConcepts)
      ? parsed.keyConcepts.map(String)
      : [],
    definitions: Array.isArray(parsed.definitions)
      ? parsed.definitions
          .filter((d): d is { term?: string; definition?: string } => Boolean(d))
          .map((d) => ({
            term: String(d.term || ''),
            definition: String(d.definition || ''),
          }))
      : [],
    formulas: Array.isArray(parsed.formulas) ? parsed.formulas.map(String) : [],
    comparisonTableMarkdown: String(parsed.comparisonTableMarkdown || ''),
    examQuestions: Array.isArray(parsed.examQuestions)
      ? parsed.examQuestions.map(String)
      : [],
    podcastScript: String(parsed.podcastScript || ''),
    mermaidDiagram: String(parsed.mermaidDiagram || ''),
    markdownSummary: String(parsed.markdownSummary || ''),
  };
}

export async function generatePracticalExercise(params: {
  topic: string;
  language: 'javascript' | 'python' | 'cpp' | 'java' | 'c' | 'scenario';
  contextText?: string;
  model?: string;
}) {
  const ai = getGeminiClient();
  const modeDesc =
    params.language === 'scenario'
      ? 'a real-world engineering/academic problem-solving scenario with interactive parameter trade-offs'
      : `a hands-on ${params.language.toUpperCase()} coding challenge with clean starter code containing TODO comments and a sample test call`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Design ${modeDesc} for a Kinesthetic learner studying "${params.topic}".
${params.contextText ? `\nCourse Reference Material:\n${params.contextText.slice(0, 6000)}` : ''}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subject: { type: Type.STRING },
            exerciseType: {
              type: Type.STRING,
              description: 'coding, scenario, or simulation',
            },
            scenarioContext: { type: Type.STRING },
            instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
            starterCode: { type: Type.STRING },
            expectedBehavior: { type: Type.STRING },
            hints: { type: Type.ARRAY, items: { type: Type.STRING } },
            simulationParams: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  label: { type: Type.STRING },
                  min: { type: Type.NUMBER },
                  max: { type: Type.NUMBER },
                  defaultValue: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                },
                required: ['name', 'label', 'min', 'max', 'defaultValue', 'unit'],
              },
            },
          },
          required: [
            'title',
            'subject',
            'exerciseType',
            'scenarioContext',
            'instructions',
            'starterCode',
            'expectedBehavior',
            'hints',
          ],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
  const rawType = String(parsed.exerciseType || 'coding');
  const exerciseType =
    rawType === 'scenario' || rawType === 'simulation' ? rawType : 'coding';

  return {
    title: String(parsed.title || `${params.topic} Hands-On Lab`),
    subject: String(parsed.subject || 'General'),
    exerciseType:
      params.language === 'scenario' && exerciseType === 'coding'
        ? 'scenario'
        : (exerciseType as 'coding' | 'scenario' | 'simulation'),
    language: params.language,
    scenarioContext: String(parsed.scenarioContext || ''),
    instructions: Array.isArray(parsed.instructions)
      ? parsed.instructions.map(String)
      : [],
    starterCode: String(parsed.starterCode || ''),
    expectedBehavior: String(parsed.expectedBehavior || ''),
    hints: Array.isArray(parsed.hints) ? parsed.hints.map(String) : [],
    simulationParams: Array.isArray(parsed.simulationParams)
      ? parsed.simulationParams
          .filter((p): p is Record<string, unknown> => Boolean(p))
          .slice(0, 4)
          .map((p) => ({
            name: String(p.name || 'param'),
            label: String(p.label || 'Parameter'),
            min: Number(p.min ?? 1),
            max: Number(p.max ?? 100),
            defaultValue: Number(p.defaultValue ?? 10),
            unit: String(p.unit || ''),
          }))
      : [],
  };
}

export async function evaluatePracticalSubmission(params: {
  title: string;
  language: string;
  expectedBehavior: string;
  submission: string;
  executionOutput?: string;
  model?: string;
}) {
  const ai = getGeminiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Evaluate a student's practical exercise submission and provide immediate, encouraging, technically accurate feedback.
Exercise: ${params.title} (${params.language})
Expected Behavior / Criteria: ${params.expectedBehavior}
${params.executionOutput ? `Observed Output:\n${params.executionOutput.slice(0, 1200)}` : ''}
Student Submission:
${params.submission.slice(0, 6000)}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            passed: { type: Type.BOOLEAN },
            scorePercent: { type: Type.INTEGER },
            feedback: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            nextStep: { type: Type.STRING },
          },
          required: [
            'passed',
            'scorePercent',
            'feedback',
            'strengths',
            'improvements',
            'nextStep',
          ],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
  const score = Math.max(0, Math.min(100, Math.round(Number(parsed.scorePercent ?? 0))));
  return {
    passed: Boolean(parsed.passed) && score >= 60,
    scorePercent: score,
    feedback: String(parsed.feedback || ''),
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String) : [],
    improvements: Array.isArray(parsed.improvements)
      ? parsed.improvements.map(String)
      : [],
    nextStep: String(parsed.nextStep || ''),
  };
}

export async function generateAiPerformanceAnalysis(params: {
  snapshot: {
    cumulativeXp: number;
    levelTitle: string;
    metrics: Record<string, number>;
    subjectPerformance: Array<{
      subject: string;
      mastery: number;
      quizAccuracy: number | null;
      studyMinutes: number;
    }>;
    varkActivityCounts: Record<string, number>;
    recentTopics: string[];
    weakNodes: Array<{ label: string; domain: string; mastery: number }>;
  };
  model?: string;
}) {
  const ai = getGeminiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: params.model || 'gemini-3.1-flash-lite',
      contents: `Analyze this student's real persisted academic telemetry and return personalized, grounded coaching recommendations. Never invent numbers not shown here. Never claim one VARK style guarantees better performance; encourage flexible multimodal practice.

Student Telemetry JSON:
${JSON.stringify(params.snapshot, null, 2)}`,
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            weakSubjects: { type: Type.ARRAY, items: { type: Type.STRING } },
            revisionTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
            quizTrendSummary: { type: Type.STRING },
            topFormats: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedActivities: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  suggestedMode: {
                    type: Type.STRING,
                    description: 'One of: visual, auditory, reading, kinesthetic, all',
                  },
                },
                required: ['title', 'reason', 'suggestedMode'],
              },
            },
            dailyTargetSuggestion: { type: Type.STRING },
          },
          required: [
            'summary',
            'weakSubjects',
            'revisionTopics',
            'quizTrendSummary',
            'topFormats',
            'recommendedActivities',
            'dailyTargetSuggestion',
          ],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
  const normalizeMode = (m: unknown) => {
    const s = String(m || 'all');
    return s === 'visual' || s === 'auditory' || s === 'reading' || s === 'kinesthetic'
      ? s
      : 'all';
  };

  return {
    summary: String(parsed.summary || ''),
    weakSubjects: Array.isArray(parsed.weakSubjects) ? parsed.weakSubjects.map(String) : [],
    revisionTopics: Array.isArray(parsed.revisionTopics)
      ? parsed.revisionTopics.map(String)
      : [],
    quizTrendSummary: String(parsed.quizTrendSummary || ''),
    topFormats: Array.isArray(parsed.topFormats) ? parsed.topFormats.map(String) : [],
    recommendedActivities: Array.isArray(parsed.recommendedActivities)
      ? parsed.recommendedActivities
          .filter((r): r is Record<string, unknown> => Boolean(r))
          .slice(0, 4)
          .map((r) => ({
            title: String(r.title || 'Practice Activity'),
            reason: String(r.reason || ''),
            suggestedMode: normalizeMode(r.suggestedMode),
          }))
      : [],
    dailyTargetSuggestion: String(parsed.dailyTargetSuggestion || ''),
    generatedAt: new Date().toISOString(),
  };
}

const PROMPT_LABELS: Record<PromptTechniqueId, string> = {
  zero_shot: 'Zero-Shot Prompting',
  few_shot: 'Few-Shot Prompting',
  role_based: 'Role-Based Prompting',
  context_rag: 'Context-Based (RAG) Prompting',
  structured_json: 'Structured Output Prompting',
  task_decomposition: 'Task Decomposition (Step-by-Step)',
};

export async function runPromptEngineeringComparison(params: {
  topic: string;
  techniques: PromptTechniqueId[];
  contextText?: string;
}): Promise<PromptComparisonResult[]> {
  const ai = getGeminiClient();
  const topic = params.topic.trim() || 'Explain A* Search Algorithm';
  const contextSnippet = (params.contextText ?? '').slice(0, 2200).trim();
  const selected = params.techniques.slice(0, 4);

  const buildPromptFor = (tech: PromptTechniqueId): { prompt: string; jsonMode?: boolean } => {
    switch (tech) {
      case 'zero_shot':
        return {
          prompt: `${topic}\nProvide a concise, accurate academic answer.`,
        };
      case 'few_shot':
        return {
          prompt: `Follow the example format below:\nExample Question: What is BFS?\nExample Output:\n- Core Idea: Explores graph level by level using a FIFO queue.\n- Complexity: Time O(V+E), Space O(V).\n- Exam Tip: Optimal for unweighted shortest paths.\n\nNow answer: ${topic}`,
        };
      case 'role_based':
        return {
          prompt: `Act as a senior Computer Science professor preparing an undergraduate student for their CSE276 viva examination. Explain: "${topic}" with intuition, an edge-case warning, and 1 likely viva question.`,
        };
      case 'context_rag':
        return {
          prompt: contextSnippet
            ? `Answer strictly using ONLY the retrieved course material below. If the material does not cover part of the question, explicitly say so.\n\nRetrieved Material:\n${contextSnippet}\n\nQuestion: ${topic}`
            : `No course document chunks matched "${topic}". Explicitly state what prerequisite document context would be required to ground this answer in syllabus notes, then give a brief foundational definition clearly labeled as general knowledge.`,
        };
      case 'structured_json':
        return {
          prompt: `Return a JSON object with keys "concept", "algorithmOrRule", "complexityOrCost", "realWorldUseCase", and "keyFormula" for: ${topic}`,
          jsonMode: true,
        };
      case 'task_decomposition':
        return {
          prompt: `Decompose "${topic}" into 4 sequential reasoning sub-tasks: (1) Problem Formulation, (2) Step-by-Step Mechanism, (3) Concrete Worked Example, (4) Advantages & Limitations.`,
        };
    }
  };

  const results = await Promise.all(
    selected.map(async (technique): Promise<PromptComparisonResult> => {
      const { prompt, jsonMode } = buildPromptFor(technique);
      const t0 = performance.now();
      const resp = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        })
      );
      const latencyMs = Math.round(performance.now() - t0);
      return {
        technique,
        label: PROMPT_LABELS[technique],
        constructedPrompt: prompt,
        output: (resp.text ?? '').trim(),
        latencyMs,
        grounded: technique === 'context_rag' && Boolean(contextSnippet),
      };
    })
  );

  return results;
}

export async function runOllamaLocalPrompt(params: {
  prompt: string;
  model?: string;
}): Promise<{
  configured: boolean;
  endpoint: string | null;
  model: string;
  responseText: string;
  message: string;
}> {
  const baseUrl = process.env.OLLAMA_BASE_URL?.trim();
  const model = (params.model || process.env.OLLAMA_MODEL || 'llama3.2').trim();
  if (!baseUrl) {
    return {
      configured: false,
      endpoint: null,
      model,
      responseText: '',
      message:
        'OLLAMA_BASE_URL is not configured in server environment. Set OLLAMA_BASE_URL (e.g. http://127.0.0.1:11434) when running Ollama locally to route prompts to a local open-weights LLM.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(baseUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new Error('Invalid protocol');
    }
  } catch {
    return {
      configured: false,
      endpoint: null,
      model,
      responseText: '',
      message: 'OLLAMA_BASE_URL is invalid.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(new URL('/api/generate', parsedUrl).toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt: params.prompt,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`Ollama returned HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as { response?: string };
    return {
      configured: true,
      endpoint: parsedUrl.origin,
      model,
      responseText: (data.response ?? '').trim(),
      message: `Connected to Ollama (${model}).`,
    };
  } catch (err) {
    return {
      configured: true,
      endpoint: parsedUrl.origin,
      model,
      responseText: '',
      message: `Could not reach Ollama at ${parsedUrl.origin}: ${err instanceof Error ? err.message : 'connection failed'}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

