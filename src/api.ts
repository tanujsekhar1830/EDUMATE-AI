import { auth } from './firebase';
import {
  AgentArchitectureSimulation,
  AgentArchitectureType,
  AiFlashcard,
  AiPerformanceAnalysis,
  AiQuizQuestion,
  AiStudyPlan,
  AppSettings,
  BayesMasteryResult,
  ChatMessageRecord,
  ChatMode,
  ChatSessionRecord,
  ConversationMemoryRecord,
  DeepLearningMlpResult,
  DocumentChunkPreview,
  DocumentRecord,
  ExperimentSummary,
  ExpertRuleEvaluation,
  FolInferenceResult,
  HillClimbingScheduleResult,
  IntegrationWebhookConfig,
  KMeansClusterResult,
  KnowledgeEdgeRecord,
  KnowledgeGraphPayload,
  KnowledgeNodeRecord,
  LearningRecordSummary,
  MasteryStatus,
  MessageFeedback,
  MultiAgentTraceResult,
  PipelineStats,
  PracticalEvaluationResult,
  PracticalExercisePayload,
  ProgressDashboardData,
  ProgressLevelInfo,
  ProgressRange,
  PromptComparisonResult,
  PromptTechniqueId,
  PropositionalLogicResult,
  QLearningResult,
  QuizAttemptRecord,
  RecentActivityItem,
  ResponseSpeed,
  SearchAlgorithmId,
  SearchComparisonRow,
  SearchExecutionResult,
  SearchGraphDefinition,
  StructuredSummaryPayload,
  StudyActivityRecord,
  StudyActivityType,
  StudyMode,
  StudyNoteRecord,
  SupervisedMlResult,
  TopicFrameRecord,
  UnifiedSearchResults,
  VarkProfileRecord,
  VarkScores,
  VarkStyle,
  VideoLectureRecord,
  XpConfig,
} from './types';

async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken(forceRefresh);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchWithAuth(url: string, options?: RequestInit): Promise<Response> {
  const makeRequest = async (forceRefresh: boolean) => {
    const authHeaders = await getAuthHeaders(forceRefresh);
    const mergedHeaders = new Headers(options?.headers);
    for (const [k, v] of Object.entries(authHeaders)) {
      if (forceRefresh || !mergedHeaders.has(k)) {
        mergedHeaders.set(k, v);
      }
    }
    return fetch(url, { ...options, headers: mergedHeaders });
  };

  let res = await makeRequest(false);
  if (res.status === 401 && auth.currentUser) {
    res = await makeRequest(true);
  }
  return res;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetchWithAuth(url, options);
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (res.ok) {
        throw new Error(`Unexpected response format from ${url}`);
      }
    }
  }
  if (!res.ok) {
    const errMsg =
      typeof data.error === 'string' && data.error
        ? data.error
        : res.status === 401
          ? 'Your session has expired. Please sign in again.'
          : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export type StreamEventCallbacks = {
  onStart?: (payload: {
    userMessage?: ChatMessageRecord;
    assistantMessageId: string;
    chatMode: ChatMode;
    varkStyle: VarkStyle;
    studyMode: StudyMode;
    language: string;
    adaptiveReason?: string;
  }) => void;
  onChunk?: (delta: string) => void;
  onDone?: (payload: {
    userMessage?: ChatMessageRecord;
    assistantMessage: ChatMessageRecord;
    sessionTitle?: string;
  }) => void;
  onEnrich?: (payload: {
    messageId: string;
    videoLectures?: VideoLectureRecord[];
    sessionTitle?: string;
    language?: string;
  }) => void;
};

async function readSseStream(
  url: string,
  body: Record<string, unknown>,
  callbacks: StreamEventCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetchWithAuth(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errJson.error || `Streaming request failed (${res.status})`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response is not available in this browser.');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx: number;
    while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
      const rawEvent = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);

      for (const line of rawEvent.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        const parsed = JSON.parse(jsonStr) as {
          type: 'start' | 'chunk' | 'done' | 'enrich' | 'error';
          delta?: string;
          error?: string;
          userMessage?: ChatMessageRecord;
          assistantMessageId?: string;
          assistantMessage?: ChatMessageRecord;
          messageId?: string;
          videoLectures?: VideoLectureRecord[];
          sessionTitle?: string;
          chatMode?: ChatMode;
          varkStyle?: VarkStyle;
          studyMode?: StudyMode;
          language?: string;
          adaptiveReason?: string;
        };

        if (parsed.type === 'error') {
          throw new Error(parsed.error || 'AI generation failed.');
        } else if (parsed.type === 'start' && parsed.assistantMessageId) {
          callbacks.onStart?.({
            userMessage: parsed.userMessage,
            assistantMessageId: parsed.assistantMessageId,
            chatMode: parsed.chatMode ?? 'open_ai',
            varkStyle: parsed.varkStyle ?? 'balanced',
            studyMode: parsed.studyMode ?? 'standard',
            language: parsed.language ?? 'Auto-detect',
            adaptiveReason: parsed.adaptiveReason,
          });
        } else if (parsed.type === 'chunk' && typeof parsed.delta === 'string') {
          callbacks.onChunk?.(parsed.delta);
        } else if (parsed.type === 'done' && parsed.assistantMessage) {
          callbacks.onDone?.({
            userMessage: parsed.userMessage,
            assistantMessage: parsed.assistantMessage,
            sessionTitle: parsed.sessionTitle,
          });
        } else if (parsed.type === 'enrich' && parsed.messageId) {
          callbacks.onEnrich?.({
            messageId: parsed.messageId,
            videoLectures: parsed.videoLectures,
            sessionTitle: parsed.sessionTitle,
            language: parsed.language,
          });
        }
      }
    }
  }
}

export const api = {
  getDashboard: () =>
    requestJson<{
      stats: PipelineStats;
      recentDocuments: DocumentRecord[];
      recentActivity: RecentActivityItem[];
      settings: AppSettings;
      geminiConfigured: boolean;
      progressSummary?: {
        cumulativeXp: number;
        level: ProgressLevelInfo;
        dailyStreak: number;
        dailyGoal: ProgressDashboardData['dailyGoal'];
      };
    }>('/api/dashboard'),

  getDocuments: () =>
    requestJson<{ documents: DocumentRecord[] }>('/api/documents'),

  uploadDocuments: async (files: File[], sessionId?: string) => {
    const formData = new FormData();
    if (sessionId) {
      formData.append('sessionId', sessionId);
    }
    files.forEach((f) => formData.append('files', f));
    const res = await fetchWithAuth('/api/documents/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.results) {
      throw new Error(data.error || 'Document upload failed.');
    }
    return data as {
      results: Array<{
        filename: string;
        status: 'indexed' | 'duplicate' | 'error';
        message: string;
        document?: DocumentRecord;
      }>;
    };
  },

  loadSampleCoursePack: () =>
    requestJson<{
      results: Array<{
        filename: string;
        status: 'indexed' | 'duplicate' | 'error';
        message?: string;
        document?: DocumentRecord;
      }>;
    }>('/api/documents/load-sample', { method: 'POST' }),

  previewDocument: (id: string) =>
    requestJson<{ previewText: string; chunks: DocumentChunkPreview[] }>(
      `/api/documents/${encodeURIComponent(id)}/preview`
    ),

  reindexDocument: (id: string) =>
    requestJson<{ document: DocumentRecord }>(
      `/api/documents/${encodeURIComponent(id)}/reindex`,
      { method: 'POST' }
    ),

  deleteDocument: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/documents/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  getSessions: () =>
    requestJson<{ sessions: ChatSessionRecord[] }>('/api/sessions'),

  createSession: (
    title?: string,
    studyMode: StudyMode = 'standard',
    chatMode: ChatMode = 'open_ai',
    varkStyle: VarkStyle = 'balanced',
    language = 'Auto-detect'
  ) =>
    requestJson<{ session: ChatSessionRecord }>('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, studyMode, chatMode, varkStyle, language }),
    }),

  updateSessionPreferences: (
    sessionId: string,
    updates: {
      sessionTitle?: string;
      studyMode?: StudyMode;
      chatMode?: ChatMode;
      varkStyle?: VarkStyle;
      language?: string;
    }
  ) =>
    requestJson<{ session: ChatSessionRecord }>(
      `/api/sessions/${encodeURIComponent(sessionId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      }
    ),

  getSessionMessages: (sessionId: string) =>
    requestJson<{ session: ChatSessionRecord; messages: ChatMessageRecord[] }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/messages`
    ),

  askQuestion: (params: {
    sessionId: string;
    question: string;
    studyMode: StudyMode;
    chatMode: ChatMode;
    varkStyle: VarkStyle;
    responseSpeed?: ResponseSpeed;
    language: string;
    includeVideos: boolean;
    attachmentNames?: string[];
  }) =>
    requestJson<{
      userMessage: ChatMessageRecord;
      assistantMessage: ChatMessageRecord;
    }>(`/api/sessions/${encodeURIComponent(params.sessionId)}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: params.question,
        studyMode: params.studyMode,
        chatMode: params.chatMode,
        varkStyle: params.varkStyle,
        responseSpeed: params.responseSpeed ?? 'fast',
        language: params.language,
        includeVideos: params.includeVideos,
        attachmentNames: params.attachmentNames ?? [],
      }),
    }),

  streamAskQuestion: (
    params: {
      sessionId: string;
      question: string;
      studyMode: StudyMode;
      chatMode: ChatMode;
      varkStyle: VarkStyle;
      responseSpeed?: ResponseSpeed;
      language: string;
      includeVideos: boolean;
      attachmentNames?: string[];
    },
    callbacks: StreamEventCallbacks,
    signal?: AbortSignal
  ) =>
    readSseStream(
      `/api/sessions/${encodeURIComponent(params.sessionId)}/ask/stream`,
      {
        question: params.question,
        studyMode: params.studyMode,
        chatMode: params.chatMode,
        varkStyle: params.varkStyle,
        responseSpeed: params.responseSpeed ?? 'fast',
        language: params.language,
        includeVideos: params.includeVideos,
        attachmentNames: params.attachmentNames ?? [],
      },
      callbacks,
      signal
    ),

  regenerateAnswer: (params: {
    sessionId: string;
    messageId: string;
    studyMode: StudyMode;
    chatMode: ChatMode;
    varkStyle: VarkStyle;
    responseSpeed?: ResponseSpeed;
    language: string;
    includeVideos: boolean;
  }) =>
    requestJson<{ assistantMessage: ChatMessageRecord }>(
      `/api/sessions/${encodeURIComponent(params.sessionId)}/regenerate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: params.messageId,
          studyMode: params.studyMode,
          chatMode: params.chatMode,
          varkStyle: params.varkStyle,
          responseSpeed: params.responseSpeed ?? 'fast',
          language: params.language,
          includeVideos: params.includeVideos,
        }),
      }
    ),

  streamRegenerateAnswer: (
    params: {
      sessionId: string;
      messageId: string;
      studyMode: StudyMode;
      chatMode: ChatMode;
      varkStyle: VarkStyle;
      responseSpeed?: ResponseSpeed;
      language: string;
      includeVideos: boolean;
    },
    callbacks: StreamEventCallbacks,
    signal?: AbortSignal
  ) =>
    readSseStream(
      `/api/sessions/${encodeURIComponent(params.sessionId)}/regenerate/stream`,
      {
        messageId: params.messageId,
        studyMode: params.studyMode,
        chatMode: params.chatMode,
        varkStyle: params.varkStyle,
        responseSpeed: params.responseSpeed ?? 'fast',
        language: params.language,
        includeVideos: params.includeVideos,
      },
      callbacks,
      signal
    ),

  streamEditAndAsk: (
    params: {
      sessionId: string;
      messageId: string;
      question: string;
      studyMode: StudyMode;
      chatMode: ChatMode;
      varkStyle: VarkStyle;
      responseSpeed?: ResponseSpeed;
      language: string;
      includeVideos: boolean;
    },
    callbacks: StreamEventCallbacks,
    signal?: AbortSignal
  ) =>
    readSseStream(
      `/api/sessions/${encodeURIComponent(params.sessionId)}/messages/${encodeURIComponent(params.messageId)}/edit/stream`,
      {
        question: params.question,
        studyMode: params.studyMode,
        chatMode: params.chatMode,
        varkStyle: params.varkStyle,
        responseSpeed: params.responseSpeed ?? 'fast',
        language: params.language,
        includeVideos: params.includeVideos,
      },
      callbacks,
      signal
    ),

  setMessageFeedback: (messageId: string, feedback: MessageFeedback) =>
    requestJson<{ updated: boolean; feedback: MessageFeedback }>(
      `/api/messages/${encodeURIComponent(messageId)}/feedback`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback }),
      }
    ),

  getLearningRecords: () =>
    requestJson<{ summary: LearningRecordSummary }>('/api/learning-records'),

  deleteLearningRecord: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/learning-records/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  clearSessionMessages: (sessionId: string) =>
    requestJson<{ cleared: boolean }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/messages`,
      { method: 'DELETE' }
    ),

  deleteSession: (sessionId: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' }
    ),

  getSuggestedQuestions: () =>
    requestJson<{ questions: string[] }>('/api/suggested-questions'),

  getPipelineStats: () =>
    requestJson<{ stats: PipelineStats; geminiConfigured: boolean }>(
      '/api/pipeline/stats'
    ),

  getLatestExperiment: () =>
    requestJson<{ summary: ExperimentSummary | null }>('/api/experiments/latest'),

  runExperiments: () =>
    requestJson<{ summary: ExperimentSummary }>('/api/experiments/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),

  getSettings: () =>
    requestJson<{ settings: AppSettings }>('/api/settings'),

  updateSettings: (partial: Partial<AppSettings>) =>
    requestJson<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    }),

  checkHealth: () =>
    requestJson<{
      status: string;
      database: string;
      geminiConfigured: boolean;
      documentsIndexed: number;
      vectorsCached: number;
      timestamp: string;
    }>('/api/health/user'),

  // Conversation Memories
  getMemories: () =>
    requestJson<{ memories: ConversationMemoryRecord[] }>('/api/memories'),

  createMemory: (params: {
    keyTopic: string;
    memoryText: string;
    factType?: ConversationMemoryRecord['fact_type'];
  }) =>
    requestJson<{ memory: ConversationMemoryRecord }>('/api/memories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  deleteMemory: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/memories/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  // Knowledge Graph
  getKnowledgeGraph: () =>
    requestJson<KnowledgeGraphPayload>('/api/knowledge-graph'),

  syncKnowledgeGraph: () =>
    requestJson<KnowledgeGraphPayload>('/api/knowledge-graph/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),

  createKnowledgeNode: (params: {
    label: string;
    domain?: string;
    mastery_score?: number;
  }) =>
    requestJson<{ node: KnowledgeNodeRecord }>('/api/knowledge-graph/nodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  updateKnowledgeNode: (
    id: string,
    updates: {
      label?: string;
      domain?: string;
      mastery_score?: number;
      status?: MasteryStatus;
    }
  ) =>
    requestJson<{ node: KnowledgeNodeRecord }>(
      `/api/knowledge-graph/nodes/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      }
    ),

  deleteKnowledgeNode: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/knowledge-graph/nodes/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  createKnowledgeEdge: (params: {
    sourceId: string;
    targetId: string;
    relation?: string;
  }) =>
    requestJson<{ edge: KnowledgeEdgeRecord }>('/api/knowledge-graph/edges', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  deleteKnowledgeEdge: (id: string) =>
    requestJson<{ deleted: boolean }>(
      `/api/knowledge-graph/edges/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  // AI Capabilities
  generateQuiz: (params: {
    topic: string;
    difficulty: string;
    count: number;
    language: string;
  }) =>
    requestJson<{ questions: AiQuizQuestion[]; grounded: boolean }>(
      '/api/ai-tools/quiz',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }
    ),

  completeQuiz: (params: {
    topic: string;
    scorePercent: number;
    domain?: string;
    subject?: string;
    correctCount?: number;
    totalCount?: number;
    minutesSpent?: number;
  }) =>
    requestJson<{
      attempt: QuizAttemptRecord;
      node: KnowledgeNodeRecord | null;
      xpAwarded: number;
      bonusAwarded: boolean;
      dailyGoalCompletedNow: boolean;
      totalXp: number;
      level: ProgressLevelInfo;
    }>('/api/ai-tools/quiz/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  generateFlashcards: (params: {
    topic: string;
    count: number;
    language: string;
  }) =>
    requestJson<{ cards: AiFlashcard[]; grounded: boolean }>(
      '/api/ai-tools/flashcards',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }
    ),

  generateStudyPlan: (params: { goal: string; days: number }) =>
    requestJson<{ plan: AiStudyPlan }>('/api/ai-tools/study-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  // Integrations
  importWebUrl: (url: string) =>
    requestJson<{ document: DocumentRecord; title: string }>(
      '/api/integrations/import-url',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      }
    ),

  exportObsidianMarkdown: async () => {
    const res = await fetchWithAuth('/api/integrations/export/markdown');
    if (!res.ok) {
      throw new Error(`Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edumate-study-pack-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  getWebhookConfig: () =>
    requestJson<{ config: IntegrationWebhookConfig }>(
      '/api/integrations/webhook'
    ),

  saveWebhookConfig: (params: {
    webhookUrl: string;
    autoSyncOnStudy: boolean;
  }) =>
    requestJson<{ config: IntegrationWebhookConfig }>(
      '/api/integrations/webhook',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }
    ),

  triggerWebhookSync: () =>
    requestJson<{
      ok: boolean;
      status: string;
      config: IntegrationWebhookConfig;
    }>('/api/integrations/webhook/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),

  // Progress, XP & VARK Learning Profile
  getProgressDashboard: (range: ProgressRange = 'weekly') =>
    requestJson<{ dashboard: ProgressDashboardData }>(
      `/api/progress?range=${encodeURIComponent(range)}`
    ),

  recordStudyActivity: (params: {
    activityType: StudyActivityType;
    topic: string;
    subject?: string;
    minutesSpent?: number;
    varkMode?: VarkStyle;
    entityId?: string;
    metadata?: Record<string, unknown>;
  }) =>
    requestJson<{
      activity: StudyActivityRecord | null;
      xpAwarded: number;
      duplicatePrevented: boolean;
      dailyGoalCompletedNow: boolean;
      totalXp: number;
      level: ProgressLevelInfo;
    }>('/api/progress/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  getXpConfig: () => requestJson<{ config: XpConfig }>('/api/progress/xp-config'),

  updateXpConfig: (partial: Partial<XpConfig>) =>
    requestJson<{ config: XpConfig }>('/api/progress/xp-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    }),

  getAiPerformanceAnalysis: () =>
    requestJson<{ analysis: AiPerformanceAnalysis }>('/api/progress/ai-analysis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),

  getVarkProfile: () =>
    requestJson<{ profile: VarkProfileRecord }>('/api/vark/profile'),

  saveVarkQuestionnaire: (params: {
    scores: VarkScores;
    answers?: Record<string, string>;
  }) =>
    requestJson<{ profile: VarkProfileRecord }>('/api/vark/questionnaire', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  // Study Notes Workspace (Reading / Writing)
  listStudyNotes: (q?: string) =>
    requestJson<{ notes: StudyNoteRecord[] }>(
      q ? `/api/notes?q=${encodeURIComponent(q)}` : '/api/notes'
    ),

  createStudyNote: (params: {
    title: string;
    subject?: string;
    content: string;
    sourceType?: StudyNoteRecord['source_type'];
    sourceId?: string | null;
    tags?: string[];
    markStudied?: boolean;
    minutesSpent?: number;
  }) =>
    requestJson<{
      note: StudyNoteRecord;
      xpResult: {
        xpAwarded: number;
        totalXp: number;
        level: ProgressLevelInfo;
        dailyGoalCompletedNow: boolean;
      } | null;
    }>('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  updateStudyNote: (
    id: string,
    updates: {
      title?: string;
      subject?: string;
      content?: string;
      tags?: string[];
      markStudied?: boolean;
      minutesSpent?: number;
    }
  ) =>
    requestJson<{
      note: StudyNoteRecord;
      xpResult: {
        xpAwarded: number;
        totalXp: number;
        level: ProgressLevelInfo;
        dailyGoalCompletedNow: boolean;
      } | null;
    }>(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    }),

  deleteStudyNote: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Summaries & Unified Search
  summarizeDocument: (id: string, language = 'Auto-detect') =>
    requestJson<{
      summary: StructuredSummaryPayload;
      xpResult: {
        xpAwarded: number;
        totalXp: number;
        level: ProgressLevelInfo;
        dailyGoalCompletedNow: boolean;
      } | null;
    }>(`/api/documents/${encodeURIComponent(id)}/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language }),
    }),

  summarizeSession: (sessionId: string, language = 'Auto-detect') =>
    requestJson<{
      summary: StructuredSummaryPayload;
      xpResult: {
        xpAwarded: number;
        totalXp: number;
        level: ProgressLevelInfo;
        dailyGoalCompletedNow: boolean;
      } | null;
    }>(`/api/sessions/${encodeURIComponent(sessionId)}/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language }),
    }),

  searchWorkspace: (q: string) =>
    requestJson<{ results: UnifiedSearchResults }>(
      `/api/search?q=${encodeURIComponent(q)}`
    ),

  // Kinesthetic Practical Exercises
  generatePracticalExercise: (params: {
    topic: string;
    language: 'javascript' | 'python' | 'cpp' | 'java' | 'c' | 'scenario';
  }) =>
    requestJson<{ exercise: PracticalExercisePayload; grounded: boolean }>(
      '/api/ai-tools/exercise',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }
    ),

  evaluatePracticalSubmission: (params: {
    title: string;
    topic: string;
    subject: string;
    language: string;
    expectedBehavior: string;
    submission: string;
    executionOutput?: string;
    entityId?: string;
    minutesSpent?: number;
  }) =>
    requestJson<{
      evaluation: PracticalEvaluationResult;
      xpResult: {
        xpAwarded: number;
        duplicatePrevented: boolean;
        dailyGoalCompletedNow: boolean;
        totalXp: number;
        level: ProgressLevelInfo;
      } | null;
    }>('/api/ai-tools/exercise/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  // CSE276 AI Algorithm Lab, Reasoning, Agents, ML/DL & Prompt Playground
  getDefaultSearchGraph: () =>
    requestJson<{ graph: SearchGraphDefinition }>('/api/ai-lab/default-graph'),

  runSearchAlgorithm: (params: {
    algorithm: SearchAlgorithmId;
    graph: SearchGraphDefinition;
    startId: string;
    goalId: string;
    compareAll?: boolean;
    preferPython?: boolean;
  }) =>
    requestJson<{
      result: SearchExecutionResult;
      comparison: SearchComparisonRow[];
    }>('/api/ai-lab/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  optimizeStudySchedule: (params: {
    topics?: Array<{
      topic: string;
      subject: string;
      mastery: number;
      difficulty: number;
      examDaysLeft: number;
      revisionNeeded?: boolean;
    }>;
    dailyHours: number;
    totalDays: number;
  }) =>
    requestJson<{ scheduleResult: HillClimbingScheduleResult }>(
      '/api/ai-lab/schedule-optimize',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }
    ),

  computeHeuristicPriority: (params: {
    mastery: number;
    difficulty: number;
    examDaysLeft: number;
    prerequisiteWeight: number;
    quizAccuracy: number;
  }) =>
    requestJson<{
      priorityScore: number;
      heuristicCostRemaining: number;
      breakdown: Array<{ factor: string; contribution: number; detail: string }>;
    }>('/api/ai-lab/heuristic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  getTopicFrames: () =>
    requestJson<{ frames: TopicFrameRecord[] }>('/api/reasoning/frames'),

  evaluateExpertRules: (params?: {
    quizAccuracy?: number;
    masteryScore?: number;
    examDaysLeft?: number;
    daysSinceLastRevision?: number;
    weakTopics?: string[];
    strongTopics?: string[];
    incompletePrerequisites?: string[];
  }) =>
    requestJson<{
      evaluation: {
        triggeredRules: ExpertRuleEvaluation[];
        allRules: ExpertRuleEvaluation[];
        summary: string;
      };
      heuristic: {
        priorityScore: number;
        heuristicCostRemaining: number;
        breakdown: Array<{ factor: string; contribution: number; detail: string }>;
      };
    }>('/api/reasoning/expert-rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params ?? {}),
    }),

  evaluatePropositionalLogic: (formula: string) =>
    requestJson<{ result: PropositionalLogicResult }>('/api/reasoning/propositional', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formula }),
    }),

  runFolInference: (params: { facts?: string[]; rules?: string[]; query?: string }) =>
    requestJson<{ result: FolInferenceResult }>('/api/reasoning/fol', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  computeBayesMastery: (params: {
    topic: string;
    priorMastery: number;
    quizPassed: boolean;
    likelihoodCorrectGivenMastery?: number;
    likelihoodCorrectGivenNonMastery?: number;
  }) =>
    requestJson<{ result: BayesMasteryResult }>('/api/reasoning/bayes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  coordinateMultiAgents: (params: {
    request: string;
    examDaysLeft?: number;
    dailyHours?: number;
  }) =>
    requestJson<{ result: MultiAgentTraceResult }>('/api/agents/coordinate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  simulateAgentArchitecture: (params: {
    architecture: AgentArchitectureType;
    quizScore: number;
    mastery: number;
    examDaysLeft: number;
    hoursAvailable: number;
    consecutiveFailures?: number;
  }) =>
    requestJson<{ result: AgentArchitectureSimulation }>('/api/agents/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  runSupervisedMl: (params: {
    studyHours: number;
    prevQuizScore: number;
    topicsCompleted: number;
    revisionFrequency: number;
    quizAccuracy: number;
    preferPython?: boolean;
  }) =>
    requestJson<{ result: SupervisedMlResult }>('/api/ml/supervised', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  runKMeansClustering: (k = 3) =>
    requestJson<{ result: KMeansClusterResult }>('/api/ml/kmeans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ k }),
    }),

  runQLearningDemo: (params: {
    episodes?: number;
    alpha?: number;
    gamma?: number;
    epsilon?: number;
  }) =>
    requestJson<{ result: QLearningResult }>('/api/ml/qlearning', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  runNeuralNetMlp: (params: {
    studyHours: number;
    prevQuizScore: number;
    topicsCompleted: number;
    revisionFrequency: number;
    quizAccuracy: number;
    epochs?: number;
    learningRate?: number;
    activation?: 'relu' | 'tanh' | 'sigmoid';
    preferPython?: boolean;
  }) =>
    requestJson<{ result: DeepLearningMlpResult }>('/api/ml/neural-net', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  comparePrompts: (params: {
    topic: string;
    techniques: PromptTechniqueId[];
  }) =>
    requestJson<{ results: PromptComparisonResult[] }>('/api/prompts/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  testOllamaPrompt: (params: { prompt: string; model?: string }) =>
    requestJson<{
      configured: boolean;
      endpoint: string | null;
      model: string;
      responseText: string;
      message: string;
    }>('/api/integrations/ollama', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  getSystemBackends: () =>
    requestJson<{
      typescriptAiEngine: boolean;
      sqlitePersistence: boolean;
      geminiConfigured: boolean;
      pythonFastApiConfigured: boolean;
      pythonFastApiReachable: boolean;
      ollamaConfigured: boolean;
      ollamaModel: string;
    }>('/api/system/backends'),
};
